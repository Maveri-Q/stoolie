//! Stoolie's shared call record on Solana.
//!
//! - `open_call` writes one record per (group, coin): which coin the group called, when it
//!   was sent, and the price then. Records have no edit or close instruction, so nobody,
//!   not even Stoolie, can change or delete a bad call.
//! - `see_call` adds one "seen" mark per Seeker per call. The mark's address is derived from
//!   (call, seeker), so the same Seeker can never be counted twice: the chain refuses.
//!
//! Only transactions whose fee payer is Stoolie's sponsor key are accepted. The sponsor (our
//! Cloudflare Worker) checks the phone's Seeker Genesis Token before it pays. On Devnet and
//! emulators there is no real SGT, so the Worker marks those as test phones (`verified = false`).
//!
//! Privacy: only a hash of the group ID goes onchain, never its name or any message text.
use anchor_lang::prelude::*;
use anchor_lang::solana_program::pubkey;

declare_id!("AHBiPe6avYpffP1mUneC53dMEzK9rzxJV5qnd1Ap8YXq");

/// Stoolie's sponsor (the Worker's fee payer). Not secret: it is a public address.
pub const SPONSOR: Pubkey = pubkey!("587R3gSgZWUkkBbEebaimxHpBs78hVziAWTzMmtWD2eo");

#[program]
pub mod stoolie_record {
    use super::*;

    pub fn open_call(ctx: Context<OpenCall>, group_hash: [u8; 8], coin: Pubkey, sent_at: i64, price_pico_usd: u64) -> Result<()> {
        require!(sent_at > 1_600_000_000, RecordError::BadTime);
        require!(sent_at <= Clock::get()?.unix_timestamp + 300, RecordError::BadTime);
        let call = &mut ctx.accounts.call;
        call.group_hash = group_hash;
        call.coin = coin;
        call.sent_at = sent_at;
        call.price_pico_usd = price_pico_usd;
        call.opened_by = ctx.accounts.witness.key();
        call.opened_at = Clock::get()?.unix_timestamp;
        call.seen_by = 0;
        call.verified_seen_by = 0;
        call.bump = ctx.bumps.call;
        emit!(CallOpened { call: call.key(), group_hash, coin, sent_at, price_pico_usd });
        Ok(())
    }

    pub fn see_call(ctx: Context<SeeCall>, seeker: Pubkey, verified: bool) -> Result<()> {
        let seen = &mut ctx.accounts.seen;
        seen.call = ctx.accounts.call.key();
        seen.seeker = seeker;
        seen.witness = ctx.accounts.witness.key();
        seen.verified = verified;
        seen.at = Clock::get()?.unix_timestamp;
        seen.bump = ctx.bumps.seen;

        let call = &mut ctx.accounts.call;
        call.seen_by = call.seen_by.checked_add(1).ok_or(RecordError::Overflow)?;
        if verified {
            call.verified_seen_by = call.verified_seen_by.checked_add(1).ok_or(RecordError::Overflow)?;
        }
        emit!(CallSeen { call: call.key(), seeker, verified, seen_by: call.seen_by });
        Ok(())
    }
}

#[derive(Accounts)]
#[instruction(group_hash: [u8; 8], coin: Pubkey)]
pub struct OpenCall<'info> {
    #[account(mut, address = SPONSOR @ RecordError::NotSponsored)]
    pub payer: Signer<'info>,
    pub witness: Signer<'info>,
    #[account(init, payer = payer, space = 8 + CallRecord::SIZE, seeds = [b"call", group_hash.as_ref(), coin.as_ref()], bump)]
    pub call: Account<'info, CallRecord>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(seeker: Pubkey)]
pub struct SeeCall<'info> {
    #[account(mut, address = SPONSOR @ RecordError::NotSponsored)]
    pub payer: Signer<'info>,
    pub witness: Signer<'info>,
    #[account(mut, seeds = [b"call", call.group_hash.as_ref(), call.coin.as_ref()], bump = call.bump)]
    pub call: Account<'info, CallRecord>,
    #[account(init, payer = payer, space = 8 + Seen::SIZE, seeds = [b"seen", call.key().as_ref(), seeker.as_ref()], bump)]
    pub seen: Account<'info, Seen>,
    pub system_program: Program<'info, System>,
}

#[account]
pub struct CallRecord {
    /// First 8 bytes of sha256("stoolie:" + group ID). Never the group's name.
    pub group_hash: [u8; 8],
    pub coin: Pubkey,
    /// When the group sent the call (unix seconds).
    pub sent_at: i64,
    /// CoinGecko USD price at the call, in millionths of a millionth of a dollar. 0 = unknown.
    pub price_pico_usd: u64,
    pub opened_by: Pubkey,
    pub opened_at: i64,
    /// Every phone that marked this call as seen, one per Seeker (or test phone).
    pub seen_by: u32,
    /// Of those, phones with a checked Seeker Genesis Token.
    pub verified_seen_by: u32,
    pub bump: u8,
}

impl CallRecord {
    pub const SIZE: usize = 8 + 32 + 8 + 8 + 32 + 8 + 4 + 4 + 1;
}

#[account]
pub struct Seen {
    pub call: Pubkey,
    /// The Seeker Genesis Token mint, or the wallet for test phones. One mark per seeker per call.
    pub seeker: Pubkey,
    pub witness: Pubkey,
    pub verified: bool,
    pub at: i64,
    pub bump: u8,
}

impl Seen {
    pub const SIZE: usize = 32 + 32 + 32 + 1 + 8 + 1;
}

#[event]
pub struct CallOpened {
    pub call: Pubkey,
    pub group_hash: [u8; 8],
    pub coin: Pubkey,
    pub sent_at: i64,
    pub price_pico_usd: u64,
}

#[event]
pub struct CallSeen {
    pub call: Pubkey,
    pub seeker: Pubkey,
    pub verified: bool,
    pub seen_by: u32,
}

#[error_code]
pub enum RecordError {
    #[msg("Only Stoolie's sponsor can pay for records.")]
    NotSponsored,
    #[msg("The call time is not believable.")]
    BadTime,
    #[msg("Too many marks.")]
    Overflow,
}
