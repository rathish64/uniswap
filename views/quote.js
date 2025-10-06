import fs from 'fs';
import pkg from 'ethers';
const { ethers, Contract } = pkg;
const { parseUnits, formatUnits } = ethers.utils;

import { POOL_ABI,FACTORY_ABI, QUOTER_ABI } from '../Abi/abi.js';

import {provider, V3_FACTORY, quoterV2 } from '../utils/const.js';

const quoter = new Contract(quoterV2, QUOTER_ABI, provider);
const factory = new Contract(V3_FACTORY, FACTORY_ABI, provider);

/**
 * Basic quote - fastest option, only gets quote data
 * Use when you only need pricing information
 */
export async function getQuoteBasic(TradeInfo) {
  try {
    const amountInRaw = parseUnits(
      String(TradeInfo.amountIn), 
      TradeInfo.InDecimal
    );
    const sqrtLimit = TradeInfo.sqrtPriceLimitX96 
      ? BigInt(TradeInfo.sqrtPriceLimitX96) 
      : 0n;

    const poolAddress = await factory.getPool(
      TradeInfo.InAddress,
      TradeInfo.OutAddress,
      TradeInfo.poolFee
    );
    console.log('In address:', TradeInfo.InAddress, 'Out address:', TradeInfo.OutAddress, 'Fee:', TradeInfo.poolFee);
    if (poolAddress === ethers.constants.AddressZero) {
      throw new Error(`No pool exists for ${TradeInfo.InSymbol}/${TradeInfo.OutSymbol} at fee ${TradeInfo.poolFee}`);
    }

    const quoteParams = {
      tokenIn: TradeInfo.InAddress,
      tokenOut: TradeInfo.OutAddress,
      amountIn: amountInRaw,
      fee: TradeInfo.poolFee,
      sqrtPriceLimitX96: sqrtLimit,
    };

    // ethers v5 syntax
    const quote = await quoter.callStatic.quoteExactInputSingle(quoteParams);

    const amountOutRaw = typeof quote === 'object' && quote.amountOut != null 
      ? quote.amountOut 
      : quote;

    const gasEstimate = typeof quote === 'object' && quote.gasEstimate != null 
      ? quote.gasEstimate 
      : null;

    const amountOut = formatUnits(amountOutRaw, TradeInfo.OutDecimal);

    return {
      ok: true,
      at: new Date().toISOString(),
      input: {
        token: TradeInfo.InAddress,
        symbol: TradeInfo.InSymbol,
        decimals: TradeInfo.InDecimal,
        amountReadable: String(TradeInfo.amountIn),
        amountRaw: amountInRaw.toString(),
      },
      output: {
        token: TradeInfo.OutAddress,
        symbol: TradeInfo.OutSymbol,
        decimals: TradeInfo.OutDecimal,
        amountReadable: amountOut,
        amountRaw: amountOutRaw.toString(),
      },
      quoteCall: {
        params: {
          ...quoteParams,
          amountIn: amountInRaw.toString(),
          sqrtPriceLimitX96: sqrtLimit.toString(),
        },
        gasEstimate: gasEstimate ? gasEstimate.toString() : null,
      },
    };
  } catch (error) {
    return { 
      ok: false, 
      error: error?.message || String(error),
      at: new Date().toISOString()
    };
  }
}

/**
 * Full quote with pool state information
 * Use when you need liquidity, price tick, and pool details
 */
export async function getQuoteFull(TradeInfo) {
  try {
    const amountInRaw = parseUnits(
      String(TradeInfo.amountIn), 
      TradeInfo.InDecimal
    );
    const sqrtLimit = TradeInfo.sqrtPriceLimitX96 
      ? BigInt(TradeInfo.sqrtPriceLimitX96) 
      : 0n;

    // Get pool address
    const poolAddress = await factory.getPool(
      TradeInfo.InAddress,
      TradeInfo.OutAddress,
      TradeInfo.poolFee
    );

    if (!poolAddress || poolAddress === ethers.constants.AddressZero) {
      throw new Error(
        `No Uniswap V3 pool exists for ${TradeInfo.InSymbol}/${TradeInfo.OutSymbol} with fee ${TradeInfo.poolFee}`
      );
    }

    // Initialize pool contract
    const pool = new Contract(poolAddress, POOL_ABI, provider);

    // Prepare quote params
    const quoteParams = {
      tokenIn: TradeInfo.InAddress,
      tokenOut: TradeInfo.OutAddress,
      amountIn: amountInRaw,
      fee: TradeInfo.poolFee,
      sqrtPriceLimitX96: sqrtLimit,
    };

    // Parallel execution for better performance
    const [quote, token0, token1, fee, liquidity, rawSlot0] = await Promise.all([
      quoter.callStatic.quoteExactInputSingle(quoteParams),
      pool.token0(),
      pool.token1(),
      pool.fee(),
      pool.liquidity(),
      pool.slot0(),
    ]);

    // Parse quote results
    const amountOutRaw = typeof quote === 'object' && quote.amountOut != null 
      ? quote.amountOut 
      : quote;

    const gasEstimate = typeof quote === 'object' && quote.gasEstimate != null 
      ? quote.gasEstimate 
      : null;

    const amountOut = formatUnits(amountOutRaw, TradeInfo.OutDecimal);

    // Normalize slot0 data structure
    const slot0 = {
      sqrtPriceX96: (rawSlot0.sqrtPriceX96 ?? rawSlot0[0])?.toString() ?? '',
      tick: Number(rawSlot0.tick ?? rawSlot0[1] ?? 0),
      observationIndex: Number(rawSlot0.observationIndex ?? rawSlot0[2] ?? 0),
      observationCardinality: Number(rawSlot0.observationCardinality ?? rawSlot0[3] ?? 0),
      observationCardinalityNext: Number(rawSlot0.observationCardinalityNext ?? rawSlot0[4] ?? 0),
      feeProtocol: Number(rawSlot0.feeProtocol ?? rawSlot0[5] ?? 0),
      unlocked: Boolean(rawSlot0.unlocked ?? rawSlot0[6] ?? true),
    };

    return {
      ok: true,
      at: new Date().toISOString(),
      route: {
        poolAddress,
        feeTier: Number(fee),
        token0,
        token1,
      },
      input: {
        token: TradeInfo.InAddress,
        symbol: TradeInfo.InSymbol,
        decimals: TradeInfo.InDecimal,
        amountReadable: String(TradeInfo.amountIn),
        amountRaw: amountInRaw.toString(),
      },
      output: {
        token: TradeInfo.OutAddress,
        symbol: TradeInfo.OutSymbol,
        decimals: TradeInfo.OutDecimal,
        amountReadable: amountOut,
        amountRaw: amountOutRaw.toString(),
      },
      quoteCall: {
        params: {
          ...quoteParams,
          amountIn: amountInRaw.toString(),
          sqrtPriceLimitX96: sqrtLimit.toString(),
        },
        gasEstimate: gasEstimate ? gasEstimate.toString() : null,
      },
      poolState: {
        token0,
        token1,
        fee: Number(fee),
        liquidity: liquidity.toString(),
        slot0,
      },
    };
  } catch (error) {
    return { 
      ok: false, 
      error: error?.message || String(error),
      at: new Date().toISOString()
    };
  }
}

/**
 * Helper function to validate trade info
 */
export function validateTradeInfo(TradeInfo) {
  const required = [
    'InAddress', 'OutAddress', 'InSymbol', 'OutSymbol',
    'amountIn', 'InDecimal', 'OutDecimal', 'poolFee'
  ];
  
  for (const field of required) {
    if (TradeInfo[field] === undefined || TradeInfo[field] === null) {
      throw new Error(`Missing required field: ${field}`);
    }
  }
  
  if (TradeInfo.amountIn <= 0) {
    throw new Error('Amount must be greater than 0');
  }
  
  return true;
}

// Export initialized contracts for reuse
export { quoter, factory };