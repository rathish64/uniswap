import { ethers, Contract } from 'ethers';
import { parseUnits, formatUnits } from 'ethers/lib/utils.js';
import { provider, V3_FACTORY, quoterV2, TOKENS } from '../utils/const.js';
import { FACTORY_ABI, POOL_ABI, QUOTER_ABI, ERC20_ABI } from '../Abi/abi.js';

const factory = new Contract(V3_FACTORY, FACTORY_ABI, provider);
const quoter = new Contract(quoterV2, QUOTER_ABI, provider);

// Common intermediate tokens for routing (WETH is the most liquid)
const COMMON_INTERMEDIATES = [
  TOKENS.WETH,
  TOKENS.USDC,
  TOKENS.USDT,
  TOKENS.DAI,
].filter(Boolean); // Filter out undefined tokens

/**
 * Check if a direct pool exists with liquidity
 * @param {string} tokenA 
 * @param {string} tokenB 
 * @param {number} fee 
 * @returns {Promise<{exists: boolean, pool: string, liquidity: string, fee: number}>}
 */
async function checkDirectPool(tokenA, tokenB, fee) {
  try {
    const poolAddress = await factory.getPool(tokenA, tokenB, fee);
    
    if (!poolAddress || poolAddress === ethers.constants.AddressZero) {
      return { exists: false, pool: null, liquidity: '0', fee };
    }

    const pool = new Contract(poolAddress, POOL_ABI, provider);
    const liquidity = await pool.liquidity();

    return {
      exists: true,
      pool: poolAddress,
      liquidity: liquidity.toString(),
      fee,
      hasLiquidity: !liquidity.isZero()
    };
  } catch (error) {
    return { exists: false, pool: null, liquidity: '0', fee, error: error.message };
  }
}

/**
 * Find the best direct pool among different fee tiers
 * @param {string} tokenA 
 * @param {string} tokenB 
 * @returns {Promise<{found: boolean, pool: string, fee: number, liquidity: string}>}
 */
async function findBestDirectPool(tokenA, tokenB) {
  const feeTiers = [500, 3000, 10000]; // 0.05%, 0.3%, 1%
  
  const poolChecks = await Promise.all(
    feeTiers.map(fee => checkDirectPool(tokenA, tokenB, fee))
  );

  // Filter pools with liquidity and sort by liquidity (highest first)
  const validPools = poolChecks
    .filter(p => p.exists && p.hasLiquidity)
    .sort((a, b) => {
      const liqA = ethers.BigNumber.from(a.liquidity);
      const liqB = ethers.BigNumber.from(b.liquidity);
      return liqB.gt(liqA) ? 1 : -1;
    });

  if (validPools.length === 0) {
    return { found: false, pool: null, fee: null, liquidity: '0', checkedFees: feeTiers };
  }

  const best = validPools[0];
  return {
    found: true,
    pool: best.pool,
    fee: best.fee,
    liquidity: best.liquidity,
    allOptions: validPools
  };
}

/**
 * Check if a multi-hop route exists through an intermediate token
 * @param {string} tokenIn 
 * @param {string} tokenOut 
 * @param {string} intermediate 
 * @returns {Promise<{exists: boolean, path: string[], fees: number[], pools: string[], liquidities: string[]}>}
 */
async function checkMultiHopRoute(tokenIn, tokenOut, intermediate) {
  try {
    // Skip if intermediate is same as input or output
    if (intermediate === tokenIn || intermediate === tokenOut) {
      return { exists: false };
    }

    // Check first hop: tokenIn -> intermediate
    const hop1 = await findBestDirectPool(tokenIn, intermediate);
    if (!hop1.found) {
      return { exists: false, reason: 'No pool for first hop' };
    }

    // Check second hop: intermediate -> tokenOut
    const hop2 = await findBestDirectPool(intermediate, tokenOut);
    if (!hop2.found) {
      return { exists: false, reason: 'No pool for second hop' };
    }

    return {
      exists: true,
      path: [tokenIn, intermediate, tokenOut],
      fees: [hop1.fee, hop2.fee],
      pools: [hop1.pool, hop2.pool],
      liquidities: [hop1.liquidity, hop2.liquidity],
      intermediate
    };
  } catch (error) {
    return { exists: false, error: error.message };
  }
}

/**
 * Get token info (symbol and decimals)
 * @param {string} tokenAddress 
 * @returns {Promise<{symbol: string, decimals: number}>}
 */
async function getTokenInfo(tokenAddress) {
  try {
    const token = new Contract(tokenAddress, ERC20_ABI, provider);
    const [symbol, decimals] = await Promise.all([
      token.symbol(),
      token.decimals()
    ]);
    return { symbol, decimals };
  } catch (error) {
    return { symbol: 'UNKNOWN', decimals: 18 };
  }
}

/**
 * Main function: Discover swap route between two tokens
 * @param {string} tokenIn - Input token address
 * @param {string} tokenOut - Output token address
 * @param {string} amountIn - Amount to swap (in readable format, e.g., "100")
 * @returns {Promise<Object>} Route information with swap possibility
 */
export async function discoverSwapRoute(tokenIn, tokenOut, amountIn = "1") {
  try {
    console.log('\n🔍 DISCOVERING SWAP ROUTE');
    console.log('From:', tokenIn);
    console.log('To:', tokenOut);

    // Validate inputs
    if (!ethers.utils.isAddress(tokenIn) || !ethers.utils.isAddress(tokenOut)) {
      throw new Error('Invalid token addresses');
    }

    if (tokenIn.toLowerCase() === tokenOut.toLowerCase()) {
      throw new Error('Input and output tokens are the same');
    }

    // Get token info
    console.log('\n📊 Fetching token info...');
    const [tokenInInfo, tokenOutInfo] = await Promise.all([
      getTokenInfo(tokenIn),
      getTokenInfo(tokenOut)
    ]);

    console.log(`Token In: ${tokenInInfo.symbol} (${tokenInInfo.decimals} decimals)`);
    console.log(`Token Out: ${tokenOutInfo.symbol} (${tokenOutInfo.decimals} decimals)`);

    // Check for direct swap
    console.log('\n🔍 Checking direct pools...');
    const directPool = await findBestDirectPool(tokenIn, tokenOut);

    if (directPool.found) {
      console.log('✅ Direct pool found!');
      console.log('Pool:', directPool.pool);
      console.log('Fee tier:', directPool.fee);
      console.log('Liquidity:', directPool.liquidity);

      // Try to get a quote for the direct swap
      let quoteResult = null;
      try {
        const amountInRaw = parseUnits(amountIn, tokenInInfo.decimals);
        const quoteParams = {
          tokenIn,
          tokenOut,
          amountIn: amountInRaw,
          fee: directPool.fee,
          sqrtPriceLimitX96: 0,
        };

        const quote = await quoter.callStatic.quoteExactInputSingle(quoteParams);
        const amountOutRaw = quote.amountOut || quote;
        const amountOut = formatUnits(amountOutRaw, tokenOutInfo.decimals);

        quoteResult = {
          amountIn,
          amountOut,
          amountInRaw: amountInRaw.toString(),
          amountOutRaw: amountOutRaw.toString(),
          priceImpact: 'N/A' // Can be calculated if needed
        };
      } catch (quoteError) {
        console.log('⚠️ Could not get quote:', quoteError.message);
      }

      return {
        ok: true,
        swapPossible: true,
        routeType: 'DIRECT',
        at: new Date().toISOString(),
        tokens: {
          in: { address: tokenIn, ...tokenInInfo },
          out: { address: tokenOut, ...tokenOutInfo }
        },
        route: {
          type: 'single-hop',
          path: [tokenIn, tokenOut],
          pools: [directPool.pool],
          fees: [directPool.fee],
          liquidities: [directPool.liquidity],
          poolDetails: directPool.allOptions
        },
        quote: quoteResult,
        recommendation: 'Use swapExactInputSingle for this trade'
      };
    }

    // No direct pool found, search for multi-hop routes
    console.log('\n🔄 No direct pool found. Searching multi-hop routes...');
    
    const multiHopResults = await Promise.all(
      COMMON_INTERMEDIATES.map(intermediate => 
        checkMultiHopRoute(tokenIn, tokenOut, intermediate)
      )
    );

    const validRoutes = multiHopResults.filter(r => r.exists);

    if (validRoutes.length === 0) {
      console.log('❌ No routes found');
      return {
        ok: true,
        swapPossible: false,
        routeType: 'NONE',
        at: new Date().toISOString(),
        tokens: {
          in: { address: tokenIn, ...tokenInInfo },
          out: { address: tokenOut, ...tokenOutInfo }
        },
        route: null,
        message: 'No swap route available. No direct pool exists and no multi-hop route found through common intermediates (WETH, USDC, USDT, DAI)',
        recommendation: 'This swap is not possible on Uniswap V3. Consider using a different DEX or bridging tokens.'
      };
    }

    // Sort routes by combined liquidity
    validRoutes.sort((a, b) => {
      const liqA = a.liquidities.reduce((sum, liq) => 
        sum.add(ethers.BigNumber.from(liq)), ethers.BigNumber.from(0)
      );
      const liqB = b.liquidities.reduce((sum, liq) => 
        sum.add(ethers.BigNumber.from(liq)), ethers.BigNumber.from(0)
      );
      return liqB.gt(liqA) ? 1 : -1;
    });

    const bestRoute = validRoutes[0];
    
    // Get intermediate token info
    const intermediateInfo = await getTokenInfo(bestRoute.intermediate);

    console.log('✅ Multi-hop route found!');
    console.log('Path:', bestRoute.path.map((addr, i) => 
      i === 0 ? tokenInInfo.symbol : 
      i === 1 ? intermediateInfo.symbol : 
      tokenOutInfo.symbol
    ).join(' → '));

    return {
      ok: true,
      swapPossible: true,
      routeType: 'MULTI_HOP',
      at: new Date().toISOString(),
      tokens: {
        in: { address: tokenIn, ...tokenInInfo },
        out: { address: tokenOut, ...tokenOutInfo },
        intermediate: { address: bestRoute.intermediate, ...intermediateInfo }
      },
      route: {
        type: 'multi-hop',
        path: bestRoute.path,
        pathSymbols: [tokenInInfo.symbol, intermediateInfo.symbol, tokenOutInfo.symbol],
        pools: bestRoute.pools,
        fees: bestRoute.fees,
        liquidities: bestRoute.liquidities,
        hops: [
          {
            from: tokenInInfo.symbol,
            to: intermediateInfo.symbol,
            pool: bestRoute.pools[0],
            fee: bestRoute.fees[0],
            liquidity: bestRoute.liquidities[0]
          },
          {
            from: intermediateInfo.symbol,
            to: tokenOutInfo.symbol,
            pool: bestRoute.pools[1],
            fee: bestRoute.fees[1],
            liquidity: bestRoute.liquidities[1]
          }
        ]
      },
      alternativeRoutes: validRoutes.slice(1).map(r => ({
        intermediate: r.intermediate,
        fees: r.fees,
        pools: r.pools
      })),
      recommendation: 'Use swapExactInputMultihop for this trade'
    };

  } catch (error) {
    console.error('❌ Error:', error.message);
    return {
      ok: false,
      swapPossible: false,
      error: error.message,
      at: new Date().toISOString()
    };
  }
}

// ============================================
// USAGE EXAMPLES
// ============================================

/*
// Example 1: Check USDC -> WETH (direct pool expected)
const route1 = await discoverSwapRoute(TOKENS.USDC, TOKENS.WETH, "100");
console.log(JSON.stringify(route1, null, 2));

// Example 2: Check SHIB -> DAI (multi-hop expected)
const route2 = await discoverSwapRoute(TOKENS.SHIB, TOKENS.DAI, "1000000");
console.log(JSON.stringify(route2, null, 2));

// Example 3: Check impossible swap
const route3 = await discoverSwapRoute(
  "0x1234567890123456789012345678901234567890",
  "0x0987654321098765432109876543210987654321",
  "1"
);
console.log(JSON.stringify(route3, null, 2));
*/

export { findBestDirectPool, checkMultiHopRoute, getTokenInfo };