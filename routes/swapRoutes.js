import express from 'express';
import { TOKENS, TOKEN_DECIMALS } from '../utils/const.js';
import { discoverSwapRoute } from '../views/routs.js';
import { toWei, fromWei } from '../utils/utils.js';
const router = express.Router();

import { swapper } from '../views/swap.js';
// Helpers
const getTokenDecimals = (symbol, chain) => {
  const chainDecimals = TOKEN_DECIMALS[chain];
  if (!chainDecimals || !chainDecimals[symbol.toUpperCase()]) {
    return 18;
  }
  return chainDecimals[symbol.toUpperCase()];
};

const getTokenAddress = (symbol) => {
  const upperSymbol = symbol.toUpperCase();
  if (!TOKENS[upperSymbol]) {
    throw new Error(`Token ${symbol} not supported. Available: ${Object.keys(TOKENS).join(', ')}`);
  }
  return TOKENS[upperSymbol];
};

/**
 * POST /api/swap/exact-input
 * Intelligent swap that automatically chooses between single-hop or multi-hop based on available routes
 */
router.post('/exact-input', async (req, res) => {
  try {
    const { tokenIn, tokenOut, amountIn, recipient, slippagePercent } = req.body;

    if (!tokenIn || !tokenOut || !amountIn) {
      return res.status(400).json({
        error: 'Missing required: tokenIn, tokenOut, amountIn'
      });
    }

    const tokenInAddress = getTokenAddress(tokenIn);
    const tokenOutAddress = getTokenAddress(tokenOut);
    const chain = process.env.chain || 'mainnet';
    const decimalsIn = getTokenDecimals(tokenIn, chain);

    console.log(`\n🔄 Smart Swap: ${amountIn} ${tokenIn} (${decimalsIn} decimals) → ${tokenOut}`);

    const amountInWei = toWei(amountIn, decimalsIn);
    console.log(`Amount in wei: ${amountInWei.toString()}`);

    // 🔍 Step 1: Discover the optimal route
    console.log('\n🔍 Discovering optimal swap route...');
    const routeDiscovery = await discoverSwapRoute(tokenInAddress, tokenOutAddress, amountIn);

    if (!routeDiscovery.ok || !routeDiscovery.swapPossible) {
      return res.status(400).json({
        success: false,
        error: 'No swap route available',
        message: routeDiscovery.message || 'Cannot find a route between these tokens',
        routeDiscovery
      });
    }

    console.log(`✅ Route found: ${routeDiscovery.routeType}`);
    console.log(`📋 Recommendation: ${routeDiscovery.recommendation}`);

    let receipt;
    let swapMethod;
    let swapDetails = {
      tokenIn,
      tokenOut,
      amountIn,
      decimalsIn,
      tokenInAddress,
      tokenOutAddress,
      routeType: routeDiscovery.routeType,
      route: routeDiscovery.route
    };

    // 🚀 Step 2: Execute swap based on route type
    if (routeDiscovery.routeType === 'DIRECT') {
      // Use single-hop swap
      console.log('\n🎯 Executing single-hop swap...');
      swapMethod = 'swapExactInputSingle';
      
      const poolFee = routeDiscovery.route.fees[0]; // Get the fee from route discovery
      
      receipt = await swapper.swapExactInputSingle(
        tokenInAddress,
        tokenOutAddress,
        amountInWei,
        { 
          recipient,
          slippagePercent: slippagePercent || 0.5,
          poolFee: poolFee
        }
      );

      swapDetails.poolFee = poolFee;
      swapDetails.poolAddress = routeDiscovery.route.pools[0];

    } else if (routeDiscovery.routeType === 'MULTI_HOP') {
      // Use multi-hop swap
      console.log('\n🔗 Executing multi-hop swap...');
      swapMethod = 'swapExactInputMultihop';
      
      const path = routeDiscovery.route.path;
      const fees = routeDiscovery.route.fees;
      
      console.log('Path:', path);
      console.log('Fees:', fees);
      
      // Calculate minimum amount out with slippage protection
      const slippage = slippagePercent || 0.5;
      const amountOutMinimum = routeDiscovery.quote 
        ? Math.floor(parseFloat(routeDiscovery.quote.amountOut) * (100 - slippage) / 100)
        : 0;

      receipt = await swapper.swapExactInputMultihop(
        path,
        fees,
        amountInWei,
        {
          recipient,
          amountOutMinimum: amountOutMinimum,
          gasBufferPct: 20
        }
      );

      swapDetails.path = path;
      swapDetails.fees = fees;
      swapDetails.intermediateToken = routeDiscovery.tokens.intermediate;
      swapDetails.hops = routeDiscovery.route.hops;
      swapDetails.amountOutMinimum = amountOutMinimum;

    } else {
      throw new Error(`Unsupported route type: ${routeDiscovery.routeType}`);
    }

    console.log(`✅ Swap completed using ${swapMethod}`);

    res.json({
      success: true,
      transactionHash: receipt.transactionHash,
      blockNumber: receipt.blockNumber,
      gasUsed: receipt.gasUsed.toString(),
      swapMethod: swapMethod,
      routeInfo: {
        type: routeDiscovery.routeType,
        recommendation: routeDiscovery.recommendation,
        route: routeDiscovery.route,
        quote: routeDiscovery.quote
      },
      swapDetails,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('\n❌ Smart swap error:', error.message);
    res.status(500).json({
      success: false,
      error: error.message,
      details: error.reason || error.code,
      timestamp: new Date().toISOString()
    });
  }
});

/**
 * POST /api/swap/exact-output
 */
router.post('/exact-output', async (req, res) => {
  try {
    const { tokenIn, tokenOut, amountOut, amountInMaximum, recipient } = req.body;

    if (!tokenIn || !tokenOut || !amountOut || !amountInMaximum) {
      return res.status(400).json({
        error: 'Missing required: tokenIn, tokenOut, amountOut, amountInMaximum'
      });
    }

    const tokenInAddress = getTokenAddress(tokenIn);
    const tokenOutAddress = getTokenAddress(tokenOut);
    const chain = process.env.chain || 'mainnet';
    const decimalsIn = getTokenDecimals(tokenIn, chain);
    const decimalsOut = getTokenDecimals(tokenOut, chain);

    const amountOutWei = toWei(amountOut, decimalsOut);
    const amountInMaximumWei = toWei(amountInMaximum, decimalsIn);

    const receipt = await swapper.swapExactOutputSingle(
      tokenInAddress,
      tokenOutAddress,
      amountOutWei,
      amountInMaximumWei,
      { recipient }
    );

    res.json({
      success: true,
      transactionHash: receipt.transactionHash,
      blockNumber: receipt.blockNumber,
      gasUsed: receipt.gasUsed.toString(),
      swapDetails: {
        tokenIn,
        tokenOut,
        amountOut,
        amountInMaximum,
        decimalsIn,
        decimalsOut,
        tokenInAddress,
        tokenOutAddress
      }
    });

  } catch (error) {
    console.error('Swap error:', error);
    res.status(500).json({
      error: error.message,
      details: error.reason || error.code
    });
  }
});

/**
 * POST /api/swap/preview
 * Preview swap without executing - shows which method would be used and route details
 */
router.post('/preview', async (req, res) => {
  try {
    const { tokenIn, tokenOut, amountIn } = req.body;

    if (!tokenIn || !tokenOut || !amountIn) {
      return res.status(400).json({
        error: 'Missing required: tokenIn, tokenOut, amountIn'
      });
    }

    const tokenInAddress = getTokenAddress(tokenIn);
    const tokenOutAddress = getTokenAddress(tokenOut);

    console.log(`\n👁️ Previewing swap: ${amountIn} ${tokenIn} → ${tokenOut}`);

    // Discover the route
    const routeDiscovery = await discoverSwapRoute(tokenInAddress, tokenOutAddress, amountIn);

    if (!routeDiscovery.ok || !routeDiscovery.swapPossible) {
      return res.json({
        success: true,
        swapPossible: false,
        message: routeDiscovery.message || 'No route available',
        routeDiscovery
      });
    }

    // Determine which swap method would be used
    let swapMethod, executionPlan;

    if (routeDiscovery.routeType === 'DIRECT') {
      swapMethod = 'swapExactInputSingle';
      executionPlan = {
        method: swapMethod,
        poolAddress: routeDiscovery.route.pools[0],
        poolFee: routeDiscovery.route.fees[0],
        path: [tokenInAddress, tokenOutAddress],
        steps: 1
      };
    } else if (routeDiscovery.routeType === 'MULTI_HOP') {
      swapMethod = 'swapExactInputMultihop';
      executionPlan = {
        method: swapMethod,
        path: routeDiscovery.route.path,
        fees: routeDiscovery.route.fees,
        pools: routeDiscovery.route.pools,
        hops: routeDiscovery.route.hops,
        steps: routeDiscovery.route.path.length - 1,
        intermediateToken: routeDiscovery.tokens.intermediate
      };
    }

    res.json({
      success: true,
      swapPossible: true,
      preview: {
        tokenIn,
        tokenOut,
        amountIn,
        swapMethod,
        routeType: routeDiscovery.routeType,
        executionPlan,
        estimatedOutput: routeDiscovery.quote,
        recommendation: routeDiscovery.recommendation
      },
      routeDetails: routeDiscovery,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Preview error:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      details: error.reason || error.code
    });
  }
});

/**
 * GET /api/swap/supported-tokens
 * Get list of supported tokens for swapping
 */
router.get('/supported-tokens', (req, res) => {
  try {
    const chain = process.env.chain || 'mainnet';
    
    res.json({
      success: true,
      data: {
        chain,
        tokens: TOKENS,
        tokenList: Object.keys(TOKENS),
        decimals: TOKEN_DECIMALS[chain] || TOKEN_DECIMALS.mainnet
      },
      message: 'These tokens can be used for swapping. Smart routing will automatically choose the best method.'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

export default router;