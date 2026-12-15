//! WardChain — on-chain score & reward ledger for a nurse triage game.
//!
//! The contract stores every player's best shift score, lifetime stats and
//! earned badges on Stellar, and mints WARD reward tokens (via a Stellar
//! Asset Contract whose admin is this contract) whenever a shift score
//! reaches the badge threshold. The browser game talks to this contract
//! directly, so every leaderboard entry is verifiable on-chain.

#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, token, Address, Env,
    String, Vec,
};

/// Score a single shift must reach to earn one badge + WARD reward.
pub const BADGE_THRESHOLD: u32 = 500;
/// WARD tokens minted per badge (7 decimal places, Stellar asset standard).
pub const WARD_PER_BADGE: i128 = 100 * 10_000_000;
/// Hard cap for leaderboard reads so calls stay cheap.
pub const MAX_TOP: u32 = 50;
/// Highest score one correctly treated patient can add in the game:
/// base 150 (100 + up to 50 patience bonus) times the max combo of 3.
/// A shift score above treated * 450 cannot come from real gameplay.
pub const MAX_SCORE_PER_TREATED: u32 = 450;
/// Sanity cap on patients treated in one 90-second shift.
pub const MAX_TREATED_PER_SHIFT: u32 = 64;
/// Leaderboard display names are short nurse names, not essays.
pub const MAX_NAME_LEN: u32 = 64;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    AlreadyRegistered = 1,
    NotRegistered = 2,
    InvalidAccuracy = 3,
    NotInitialized = 4,
    AlreadyInitialized = 5,
    InvalidScore = 6,
    InvalidName = 7,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PlayerData {
    pub name: String,
    pub best_score: u32,
    pub total_shifts: u32,
    pub total_treated: u32,
    pub badges: u32,
    pub ward_points: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct LeaderboardEntry {
    pub player: Address,
    pub name: String,
    pub best_score: u32,
    pub badges: u32,
    pub total_shifts: u32,
}

/// Emitted for every submitted shift so indexers and judges can audit
/// results without trusting the game server (there is none).
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ShiftSubmitted {
    #[topic]
    pub player: Address,
    pub score: u32,
    pub treated: u32,
    pub accuracy_bps: u32,
    pub badge_earned: bool,
}

#[contracttype]
enum DataKey {
    Admin,
    Token,
    Players,
    Player(Address),
}

#[contract]
pub struct WardChain;

#[contractimpl]
impl WardChain {
    /// One-time setup. `admin` may later attach the WARD token contract.
    pub fn init(env: Env, admin: Address) -> Result<(), Error> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(Error::AlreadyInitialized);
        }
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage()
            .instance()
            .set(&DataKey::Players, &Vec::<Address>::new(&env));
        Ok(())
    }

    /// Attach the WARD Stellar Asset Contract. This contract must be the
    /// SAC admin so it can mint badge rewards. Admin only.
    pub fn set_token(env: Env, token: Address) -> Result<(), Error> {
        let admin: Address = env
            .storage()
            .instance()
            .get(&DataKey::Admin)
            .ok_or(Error::NotInitialized)?;
        admin.require_auth();
        env.storage().instance().set(&DataKey::Token, &token);
        Ok(())
    }

    /// Register a player once, with a display name for the leaderboard.
    pub fn register_player(env: Env, player: Address, name: String) -> Result<(), Error> {
        player.require_auth();
        if name.is_empty() || name.len() > MAX_NAME_LEN {
            return Err(Error::InvalidName);
        }
        let key = DataKey::Player(player.clone());
        if env.storage().persistent().has(&key) {
            return Err(Error::AlreadyRegistered);
        }
        let data = PlayerData {
            name,
            best_score: 0,
            total_shifts: 0,
            total_treated: 0,
            badges: 0,
            ward_points: 0,
        };
        env.storage().persistent().set(&key, &data);
        let mut players: Vec<Address> = env
            .storage()
            .instance()
            .get(&DataKey::Players)
            .unwrap_or(Vec::new(&env));
        players.push_back(player);
        env.storage().instance().set(&DataKey::Players, &players);
        bump_ttl(&env, &key);
        Ok(())
    }

    /// Record a finished shift. Updates the best score, lifetime totals,
    /// and mints a badge reward when the score reaches the threshold.
    /// Returns the player's updated record.
    pub fn submit_shift(
        env: Env,
        player: Address,
        score: u32,
        treated: u32,
        accuracy_bps: u32,
    ) -> Result<PlayerData, Error> {
        player.require_auth();
        if accuracy_bps > 10_000 {
            return Err(Error::InvalidAccuracy);
        }
        if treated > MAX_TREATED_PER_SHIFT || score > treated.saturating_mul(MAX_SCORE_PER_TREATED)
        {
            return Err(Error::InvalidScore);
        }
        let key = DataKey::Player(player.clone());
        let mut data: PlayerData = env
            .storage()
            .persistent()
            .get(&key)
            .ok_or(Error::NotRegistered)?;

        if score > data.best_score {
            data.best_score = score;
        }
        data.total_shifts += 1;
        data.total_treated += treated;

        let badge_earned = score >= BADGE_THRESHOLD;
        if badge_earned {
            data.badges += 1;
            data.ward_points += WARD_PER_BADGE;
            mint_ward(&env, &player);
        }

        env.storage().persistent().set(&key, &data);
        bump_ttl(&env, &key);

        ShiftSubmitted {
            player,
            score,
            treated,
            accuracy_bps,
            badge_earned,
        }
        .publish(&env);
        Ok(data)
    }

    /// Full record for one player, or None if not registered.
    pub fn get_player(env: Env, player: Address) -> Option<PlayerData> {
        env.storage().persistent().get(&DataKey::Player(player))
    }

    /// Top players by best score, highest first. `limit` is capped.
    pub fn get_top(env: Env, limit: u32) -> Vec<LeaderboardEntry> {
        let players: Vec<Address> = env
            .storage()
            .instance()
            .get(&DataKey::Players)
            .unwrap_or(Vec::new(&env));

        let mut entries: Vec<LeaderboardEntry> = Vec::new(&env);
        for player in players.iter() {
            if let Some(data) = env
                .storage()
                .persistent()
                .get::<_, PlayerData>(&DataKey::Player(player.clone()))
            {
                entries.push_back(LeaderboardEntry {
                    player,
                    name: data.name,
                    best_score: data.best_score,
                    badges: data.badges,
                    total_shifts: data.total_shifts,
                });
            }
        }

        // Insertion sort, descending by best_score. Player counts in a
        // hackathon demo are small, so O(n^2) is fine and predictable.
        let n = entries.len();
        for i in 1..n {
            let mut j = i;
            while j > 0 {
                let prev = entries.get(j - 1).unwrap();
                let cur = entries.get(j).unwrap();
                if cur.best_score > prev.best_score {
                    entries.set(j - 1, cur);
                    entries.set(j, prev);
                    j -= 1;
                } else {
                    break;
                }
            }
        }

        let cap = if limit == 0 || limit > MAX_TOP {
            MAX_TOP
        } else {
            limit
        };
        let mut out: Vec<LeaderboardEntry> = Vec::new(&env);
        for entry in entries.iter() {
            if out.len() >= cap {
                break;
            }
            out.push_back(entry);
        }
        out
    }

    pub fn get_player_count(env: Env) -> u32 {
        let players: Vec<Address> = env
            .storage()
            .instance()
            .get(&DataKey::Players)
            .unwrap_or(Vec::new(&env));
        players.len()
    }

    pub fn badge_threshold(_env: Env) -> u32 {
        BADGE_THRESHOLD
    }
}

fn mint_ward(env: &Env, player: &Address) {
    if let Some(token_id) = env.storage().instance().get::<_, Address>(&DataKey::Token) {
        let client = token::StellarAssetClient::new(env, &token_id);
        client.mint(player, &WARD_PER_BADGE);
    }
}

fn bump_ttl(env: &Env, player_key: &DataKey) {
    // Keep the contract instance and the acting player's entry alive for
    // ~30 days of ledgers (518,400 ledgers at ~5s each) from every write,
    // so leaderboard data cannot archive mid-judging while the game is
    // being played. Both entries must be extended: bumping only the
    // instance leaves per-player records to expire on their own.
    // threshold == extend_to so every write resets the full window
    // instead of waiting until the entry is nearly expired.
    let threshold = 518_400;
    let extend_to = 518_400;
    env.storage().instance().extend_ttl(threshold, extend_to);
    env.storage()
        .persistent()
        .extend_ttl(player_key, threshold, extend_to);
}

#[cfg(test)]
mod test;
