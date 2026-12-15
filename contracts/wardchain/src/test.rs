#![cfg(test)]

use super::*;
use soroban_sdk::{
    testutils::{
        storage::{Instance as _, Persistent as _},
        Address as _,
    },
    token, Address, Env, String,
};

fn setup() -> (Env, WardChainClient<'static>, Address) {
    let env = Env::default();
    env.mock_all_auths();
    let contract_id = env.register(WardChain, ());
    let client = WardChainClient::new(&env, &contract_id);
    let admin = Address::generate(&env);
    client.init(&admin);
    (env, client, admin)
}

#[test]
fn register_and_get_player() {
    let (env, client, _admin) = setup();
    let nurse = Address::generate(&env);
    client.register_player(&nurse, &String::from_str(&env, "Nurse Alya"));

    let data = client.get_player(&nurse).expect("player exists");
    assert_eq!(data.best_score, 0);
    assert_eq!(data.total_shifts, 0);
    assert_eq!(client.get_player_count(), 1);
}

#[test]
fn double_register_fails() {
    let (env, client, _admin) = setup();
    let nurse = Address::generate(&env);
    client.register_player(&nurse, &String::from_str(&env, "Nurse Alya"));
    let res = client.try_register_player(&nurse, &String::from_str(&env, "Again"));
    assert_eq!(res, Err(Ok(Error::AlreadyRegistered)));
}

#[test]
fn submit_shift_updates_best_score() {
    let (env, client, _admin) = setup();
    let nurse = Address::generate(&env);
    client.register_player(&nurse, &String::from_str(&env, "Nurse Bimo"));

    client.submit_shift(&nurse, &300, &8, &7500);
    let data = client.submit_shift(&nurse, &420, &11, &8200);
    assert_eq!(data.best_score, 420);
    assert_eq!(data.total_shifts, 2);
    assert_eq!(data.total_treated, 19);

    // A weaker shift must not lower the best score.
    let data = client.submit_shift(&nurse, &100, &3, &5000);
    assert_eq!(data.best_score, 420);
    assert_eq!(data.total_shifts, 3);
}

#[test]
fn submit_shift_requires_registration() {
    let (env, client, _admin) = setup();
    let stranger = Address::generate(&env);
    let res = client.try_submit_shift(&stranger, &100, &1, &5000);
    assert_eq!(res, Err(Ok(Error::NotRegistered)));
}

#[test]
fn badge_threshold_mints_ward() {
    let (env, client, admin) = setup();

    // Create a WARD Stellar Asset Contract administered by our contract.
    let sac = env.register_stellar_asset_contract_v2(admin.clone());
    let token_client = token::Client::new(&env, &sac.address());
    let sac_admin = token::StellarAssetClient::new(&env, &sac.address());
    sac_admin.set_admin(&client.address);
    client.set_token(&sac.address());

    let nurse = Address::generate(&env);
    client.register_player(&nurse, &String::from_str(&env, "Nurse Citra"));

    // Below threshold: no badge, no tokens.
    let data = client.submit_shift(&nurse, &499, &9, &7000);
    assert_eq!(data.badges, 0);
    assert_eq!(token_client.balance(&nurse), 0);

    // At threshold: one badge + 100 WARD.
    let data = client.submit_shift(&nurse, &500, &12, &9000);
    assert_eq!(data.badges, 1);
    assert_eq!(data.ward_points, WARD_PER_BADGE);
    assert_eq!(token_client.balance(&nurse), WARD_PER_BADGE);
}

#[test]
fn leaderboard_is_sorted_by_best_score() {
    let (env, client, _admin) = setup();
    let a = Address::generate(&env);
    let b = Address::generate(&env);
    let c = Address::generate(&env);
    client.register_player(&a, &String::from_str(&env, "A"));
    client.register_player(&b, &String::from_str(&env, "B"));
    client.register_player(&c, &String::from_str(&env, "C"));

    client.submit_shift(&a, &250, &5, &6000);
    client.submit_shift(&b, &900, &20, &9500);
    client.submit_shift(&c, &600, &14, &8000);

    let top = client.get_top(&10);
    assert_eq!(top.len(), 3);
    assert_eq!(top.get(0).unwrap().best_score, 900);
    assert_eq!(top.get(1).unwrap().best_score, 600);
    assert_eq!(top.get(2).unwrap().best_score, 250);

    let top2 = client.get_top(&2);
    assert_eq!(top2.len(), 2);
}

#[test]
fn invalid_accuracy_rejected() {
    let (env, client, _admin) = setup();
    let nurse = Address::generate(&env);
    client.register_player(&nurse, &String::from_str(&env, "Nurse Dedi"));
    let res = client.try_submit_shift(&nurse, &100, &1, &10_001);
    assert_eq!(res, Err(Ok(Error::InvalidAccuracy)));
}

#[test]
fn impossible_score_rejected() {
    let (env, client, _admin) = setup();
    let nurse = Address::generate(&env);
    client.register_player(&nurse, &String::from_str(&env, "Nurse Eka"));

    // 451 points from 1 treated patient exceeds the game's 450 max.
    let res = client.try_submit_shift(&nurse, &451, &1, &9000);
    assert_eq!(res, Err(Ok(Error::InvalidScore)));

    // Points without any treated patient are impossible.
    let res = client.try_submit_shift(&nurse, &100, &0, &9000);
    assert_eq!(res, Err(Ok(Error::InvalidScore)));

    // More treated patients than a 90-second shift can spawn.
    let res = client.try_submit_shift(&nurse, &100, &65, &9000);
    assert_eq!(res, Err(Ok(Error::InvalidScore)));

    // The exact cap is legitimate gameplay.
    let data = client.submit_shift(&nurse, &450, &1, &10_000);
    assert_eq!(data.best_score, 450);
}

#[test]
fn invalid_name_rejected() {
    let (env, client, _admin) = setup();
    let nurse = Address::generate(&env);

    let res = client.try_register_player(&nurse, &String::from_str(&env, ""));
    assert_eq!(res, Err(Ok(Error::InvalidName)));

    let long_name = String::from_str(
        &env,
        "Nurse With A Name That Is Far Too Long For A Leaderboard Entry!!!",
    );
    let res = client.try_register_player(&nurse, &long_name);
    assert_eq!(res, Err(Ok(Error::InvalidName)));

    client.register_player(&nurse, &String::from_str(&env, "Nurse Fajar"));
    assert_eq!(client.get_player_count(), 1);
}

#[test]
fn writes_bump_player_and_instance_ttl() {
    let (env, client, _admin) = setup();
    let nurse = Address::generate(&env);
    client.register_player(&nurse, &String::from_str(&env, "Nurse Gita"));
    client.submit_shift(&nurse, &300, &5, &8000);

    let (player_ttl, instance_ttl) = env.as_contract(&client.address, || {
        let key = DataKey::Player(nurse.clone());
        (
            env.storage().persistent().get_ttl(&key),
            env.storage().instance().get_ttl(),
        )
    });
    assert!(player_ttl > 500_000, "player TTL was {player_ttl}");
    assert!(instance_ttl > 500_000, "instance TTL was {instance_ttl}");
}
