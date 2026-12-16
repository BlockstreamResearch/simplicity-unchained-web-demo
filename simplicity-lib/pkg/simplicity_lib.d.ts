/* tslint:disable */
/* eslint-disable */

/**
 * r" Addresses with their script hashes, for finding coins.
 */
export function addresses(request: string): string;

/**
 * r" Approves a transaction as another person.
 */
export function approve(request: string): string;

/**
 * r" Builds a payment that returns what is left to the contract.
 */
export function build(request: string): string;

/**
 * r" Checks the service's answers before funding.
 */
export function check_service(request: string): string;

/**
 * r" The request that asks the service to derive the contract.
 */
export function contract_request(request: string): string;

/**
 * r" The request that asks the service to co-sign.
 */
export function cosign_request(request: string): string;

/**
 * r" Compiles a policy and derives its wallet.
 */
export function create_contract(request: string): string;

/**
 * r" Runs the policy.
 */
export function evaluate(request: string): string;

/**
 * r" Checks the service's signatures, adds the user's and finalizes.
 */
export function finish(request: string): string;

/**
 * r" The jets that a policy can use.
 */
export function jets(request: string): string;

/**
 * r" Reads a contract file.
 */
export function open_contract(request: string): string;

/**
 * r" Spends with the recovery key, without the service.
 */
export function recover(request: string): string;

/**
 * r" SimplicityHL source of common rules.
 */
export function rules(request: string): string;

/**
 * r" Asset and amount of a Liquid coin.
 */
export function unblind(request: string): string;
