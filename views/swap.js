import express from 'express';
import { ethers } from 'ethers';
import {SwapRouter, provider, wallet,V3_FACTORY} from '../utils/const.js';

import { ERC20_ABI, SWAP_ROUTER_ABI, POOL_ABI, FACTORY_ABI } from '../Abi/abi.js';

function pickFeePerGas(feeData) {
  if (feeData.maxFeePerGas && feeData.maxPriorityFeePerGas) {
    return {
      style: "eip1559",
      maxFeePerGas: feeData.maxFeePerGas,
      maxPriorityFeePerGas: feeData.maxPriorityFeePerGas,
      priceForCalc: feeData.maxFeePerGas,
    };
  }
  return {
    style: "legacy",
    gasPrice: feeData.gasPrice,
    priceForCalc: feeData.gasPrice,
  };
}

async function findPoolWithLiquidity(tokenA, tokenB, feeCandidates = [500, 3000, 10000]) {
  const factory = new ethers.Contract(V3_FACTORY, FACTORY_ABI, provider);
  for (const fee of feeCandidates) {
    try {
      const pool = await factory.getPool(tokenA, tokenB, fee);
      if (pool && pool !== ethers.constants.AddressZero) {
        const poolC = new ethers.Contract(pool, POOL_ABI, provider);
        const liq = await poolC.liquidity();
        if (!liq.isZero()) {
          console.log('Found pool with liquidity:', { pool, fee, liquidity: liq.toString() });
          return { pool, fee, liquidity: liq };
        }
      }
    } catch (e) {
      console.log(`No pool for fee ${fee}:`, e.message);
    }
  }
  return null;
}

class UniswapV3Swapper {
  constructor(defaultPoolFee = 3000) {
    this.provider = provider;
    this.signer = wallet;
    this.swapRouter = new ethers.Contract(SwapRouter, SWAP_ROUTER_ABI, wallet);
    this.defaultPoolFee = defaultPoolFee;
  }
  async _getSignerAddress() {
    return await this.signer.getAddress();
  }

  async _checkBalance(tokenAddress, owner, requiredAmountBN) {
    const token = new ethers.Contract(tokenAddress, ERC20_ABI, this.signer);
    const balance = await token.balanceOf(owner);
    console.log(`[Balance] Required: ${requiredAmountBN.toString()}, Available: ${balance.toString()}`);
    
    if (balance.lt(requiredAmountBN)) {
      throw new Error(
        `Insufficient token balance. Required: ${requiredAmountBN.toString()}, Available: ${balance.toString()}`
      );
    }
    return balance;
  }

  async _ensureAllowance(tokenAddress, owner, spender, requiredAmountBN) {
    const token = new ethers.Contract(tokenAddress, ERC20_ABI, this.signer);
    
    const currentAllowance = await token.allowance(owner, spender);
    console.log(`[Allowance] Current: ${currentAllowance.toString()}, Required: ${requiredAmountBN.toString()}`);
    
    if (currentAllowance.lt(requiredAmountBN)) {
      console.log('[Allowance] Approving tokens...');
      
      // Reset to 0 first for tokens like USDT (safety measure)
      if (!currentAllowance.isZero()) {
        console.log('[Allowance] Resetting to 0...');
        const resetTx = await token.approve(spender, 0);
        await resetTx.wait();
      }
      
      // Approve new amount
      const approveTx = await token.approve(spender, requiredAmountBN);
      console.log('[Allowance] Tx:', approveTx.hash);
      const approveReceipt = await approveTx.wait();
      console.log('[Allowance] Confirmed in block:', approveReceipt.blockNumber);
      
      // Verify
      const newAllowance = await token.allowance(owner, spender);
      if (newAllowance.lt(requiredAmountBN)) {
        throw new Error('Approval failed');
      }
      console.log('[Allowance] Verified:', newAllowance.toString());
    } else {
      console.log('[Allowance] Sufficient');
    }
  }

  _checkNativeBalanceOrThrow(nativeBalanceBN, gasEstimateBN, feePerGasBN, ethValueBN) {
    const totalCost = gasEstimateBN.mul(feePerGasBN).add(ethValueBN || ethers.constants.Zero);
    console.log(`[ETH Balance] Need: ${ethers.utils.formatEther(totalCost)}, Have: ${ethers.utils.formatEther(nativeBalanceBN)}`);
    
    if (nativeBalanceBN.lt(totalCost)) {
      throw new Error(
        `Insufficient ETH. Need: ${ethers.utils.formatEther(totalCost)}, Have: ${ethers.utils.formatEther(nativeBalanceBN)}`
      );
    }
  }

  /**
   * SwapRouter02 - NO DEADLINE in params!
   */
  async swapExactInputSingle(tokenIn, tokenOut, amountIn, opts = {}) {
    console.log('\n=== SWAP EXACT INPUT (SwapRouter02) ===');
    console.log('Params:', { tokenIn, tokenOut, amountIn: amountIn.toString(), opts });
    
    const owner = await this._getSignerAddress();
    const recipient = opts.recipient || owner;
    const isNativeIn = !!opts.isNativeIn;
    const gasBufferPct = opts.gasBufferPct ?? 15;
    console.log('Owner:', owner);
    console.log('Recipient:', recipient);

    // Find pool
    console.log('\n--- Finding Pool ---');
    const poolInfo = await findPoolWithLiquidity(tokenIn, tokenOut);
    if (!poolInfo) {
      throw new Error('No pool found with liquidity');
    }
    console.log('Pool:', poolInfo.pool);
    console.log('Fee tier:', poolInfo.fee);

    const poolFee = opts.poolFee ?? poolInfo.fee;

    const amountInBN = ethers.BigNumber.isBigNumber(amountIn)
      ? amountIn
      : ethers.BigNumber.from(amountIn);

    // Check balance
    if (!isNativeIn) {
      console.log('\n--- Checking Balance ---');
      await this._checkBalance(tokenIn, owner, amountInBN);
    }

    // Fetch network data
    console.log('\n--- Network Data ---');
    const [nativeBalance, feeData] = await Promise.all([
      this.provider.getBalance(owner),
      this.provider.getFeeData(),
    ]);
    const fee = pickFeePerGas(feeData);
    console.log('Fee type:', fee.style);

    // Approve
    if (!isNativeIn) {
      console.log('\n--- Approval ---');
      await this._ensureAllowance(tokenIn, owner, this.swapRouter.address, amountInBN);
    }

    // CRITICAL: SwapRouter02 params - NO DEADLINE!
    const params = {
      tokenIn,
      tokenOut,
      fee: poolFee,
      recipient,
      amountIn: amountInBN,
      amountOutMinimum: 0, // TODO: Add slippage protection
      sqrtPriceLimitX96: 0,
    };
    
    console.log('\n--- Swap Params (SwapRouter02) ---');
    console.log('tokenIn:', params.tokenIn);
    console.log('tokenOut:', params.tokenOut);
    console.log('fee:', params.fee);
    console.log('recipient:', params.recipient);
    console.log('amountIn:', params.amountIn.toString());
    console.log('amountOutMinimum:', params.amountOutMinimum);
    console.log('sqrtPriceLimitX96:', params.sqrtPriceLimitX96);
    console.log('❌ NO deadline parameter for SwapRouter02!');

    const baseOverrides = {
      value: isNativeIn ? amountInBN : 0,
    };

    // Static call test
    console.log('\n--- Testing Static Call ---');
    try {
      const result = await this.swapRouter.callStatic.exactInputSingle(params, baseOverrides);
      console.log('[Static Call] Success! Expected output:', result.toString());
    } catch (staticError) {
      console.error('[Static Call] FAILED:', staticError.message);
      throw new Error(`Swap would fail: ${staticError.reason || staticError.message}`);
    }

    // Estimate gas
    console.log('\n--- Gas Estimation ---');
    let gasEstimate;
    try {
      gasEstimate = await this.swapRouter.estimateGas.exactInputSingle(params, baseOverrides);
      console.log('Gas estimate:', gasEstimate.toString());
    } catch (gasError) {
      console.error('[Gas] FAILED:', gasError.message);
      throw new Error(`Cannot estimate gas: ${gasError.reason || gasError.message}`);
    }
    
    const gasLimit = gasEstimate.mul(100 + gasBufferPct).div(100);
    console.log('Gas limit (with buffer):', gasLimit.toString());

    // Build overrides
    let overrides;
    if (fee.style === "eip1559") {
      overrides = {
        ...baseOverrides,
        gasLimit,
        maxFeePerGas: fee.maxFeePerGas,
        maxPriorityFeePerGas: fee.maxPriorityFeePerGas,
      };
      this._checkNativeBalanceOrThrow(nativeBalance, gasEstimate, fee.maxFeePerGas, baseOverrides.value);
    } else {
      overrides = {
        ...baseOverrides,
        gasLimit,
        gasPrice: fee.gasPrice,
      };
      this._checkNativeBalanceOrThrow(nativeBalance, gasEstimate, fee.gasPrice, baseOverrides.value);
    }

    // Execute
    console.log('\n--- Executing Swap ---');
    const tx = await this.swapRouter.exactInputSingle(params, overrides);
    console.log('Tx hash:', tx.hash);
    console.log('Waiting for confirmation...');
    
    const receipt = await tx.wait();
    console.log('✅ CONFIRMED!');
    console.log('Block:', receipt.blockNumber);
    console.log('Gas used:', receipt.gasUsed.toString());
    console.log('=== SWAP COMPLETE ===\n');
    
    return receipt;
  }

  async swapExactOutputSingle(tokenIn, tokenOut, amountOut, amountInMaximum, opts = {}) {
    const owner = await this._getSignerAddress();
    const recipient = opts.recipient || owner;
    const isNativeIn = !!opts.isNativeIn;
    const gasBufferPct = opts.gasBufferPct ?? 15;

    const poolInfo = await findPoolWithLiquidity(tokenIn, tokenOut);
    if (!poolInfo) {
      throw new Error('No pool found');
    }
    const poolFee = opts.poolFee ?? poolInfo.fee;

    const amountOutBN = ethers.BigNumber.isBigNumber(amountOut)
      ? amountOut
      : ethers.BigNumber.from(amountOut);

    const amountInMaxBN = ethers.BigNumber.isBigNumber(amountInMaximum)
      ? amountInMaximum
      : ethers.BigNumber.from(amountInMaximum);

    if (!isNativeIn) {
      await this._checkBalance(tokenIn, owner, amountInMaxBN);
    }

    const [nativeBalance, feeData] = await Promise.all([
      this.provider.getBalance(owner),
      this.provider.getFeeData(),
    ]);
    const fee = pickFeePerGas(feeData);

    if (!isNativeIn) {
      await this._ensureAllowance(tokenIn, owner, this.swapRouter.address, amountInMaxBN);
    }

    // SwapRouter02: NO DEADLINE
    const params = {
      tokenIn,
      tokenOut,
      fee: poolFee,
      recipient,
      amountOut: amountOutBN,
      amountInMaximum: amountInMaxBN,
      sqrtPriceLimitX96: 0,
    };

    const baseOverrides = {
      value: isNativeIn ? amountInMaxBN : 0,
    };

    // Test static call
    await this.swapRouter.callStatic.exactOutputSingle(params, baseOverrides);

    const gasEstimate = await this.swapRouter.estimateGas.exactOutputSingle(params, baseOverrides);
    const gasLimit = gasEstimate.mul(100 + gasBufferPct).div(100);

    let overrides;
    if (fee.style === "eip1559") {
      overrides = {
        ...baseOverrides,
        gasLimit,
        maxFeePerGas: fee.maxFeePerGas,
        maxPriorityFeePerGas: fee.maxPriorityFeePerGas,
      };
      this._checkNativeBalanceOrThrow(nativeBalance, gasEstimate, fee.maxFeePerGas, baseOverrides.value);
    } else {
      overrides = {
        ...baseOverrides,
        gasLimit,
        gasPrice: fee.gasPrice,
      };
      this._checkNativeBalanceOrThrow(nativeBalance, gasEstimate, fee.gasPrice, baseOverrides.value);
    }

    const tx = await this.swapRouter.exactOutputSingle(params, overrides);
    const receipt = await tx.wait();
    return receipt;
  }

  async swapExactInputMultihop(path, fees, amountIn, opts = {}) {
    console.log('\n=== SWAP EXACT INPUT MULTIHOP (SwapRouter02) ===');
    console.log('Path:', path);
    console.log('Fees:', fees);
    console.log('Amount In:', amountIn.toString());
    
    // Validate inputs
    if (!Array.isArray(path) || path.length < 2) {
      throw new Error('Path must be an array with at least 2 tokens');
    }
    if (!Array.isArray(fees) || fees.length !== path.length - 1) {
      throw new Error('Fees array must have length = path.length - 1');
    }
    
    const owner = await this._getSignerAddress();
    const recipient = opts.recipient || owner;
    const isNativeIn = !!opts.isNativeIn;
    const gasBufferPct = opts.gasBufferPct ?? 15;
    const amountOutMinimum = opts.amountOutMinimum ?? 0;
    
    console.log('Owner:', owner);
    console.log('Recipient:', recipient);
    console.log('Native In:', isNativeIn);

    const tokenIn = path[0];
    const tokenOut = path[path.length - 1];

    const amountInBN = ethers.BigNumber.isBigNumber(amountIn)
      ? amountIn
      : ethers.BigNumber.from(amountIn);

    // Check balance
    if (!isNativeIn) {
      console.log('\n--- Checking Balance ---');
      await this._checkBalance(tokenIn, owner, amountInBN);
    }

    // Fetch network data
    console.log('\n--- Network Data ---');
    const [nativeBalance, feeData] = await Promise.all([
      this.provider.getBalance(owner),
      this.provider.getFeeData(),
    ]);
    const fee = pickFeePerGas(feeData);
    console.log('Fee type:', fee.style);

    // Approve
    if (!isNativeIn) {
      console.log('\n--- Approval ---');
      await this._ensureAllowance(tokenIn, owner, this.swapRouter.address, amountInBN);
    }

    // Encode the path for multi-hop
    // Format: token0 + fee0 + token1 + fee1 + token2...
    console.log('\n--- Encoding Path ---');
    
    // Build the path by concatenating: token + fee + token + fee + token...
    const pathSegments = [path[0]]; // Start with first token
    
    for (let i = 0; i < fees.length; i++) {
      pathSegments.push(fees[i]);
      pathSegments.push(path[i + 1]);
    }
    
    // Build types array: ['address', 'uint24', 'address', 'uint24', 'address', ...]
    const types = [];
    for (let i = 0; i < pathSegments.length; i++) {
      if (i % 2 === 0) {
        types.push('address');
      } else {
        types.push('uint24');
      }
    }
    
    // Encode the complete path
    const encodedPath = ethers.utils.solidityPack(types, pathSegments);
    
    console.log('Path segments:', pathSegments);
    console.log('Encoded path:', encodedPath);
    console.log('Encoded path length:', encodedPath.length, 'bytes');

    // Build params for exactInput (multi-hop)
    const params = {
      path: encodedPath,
      recipient: recipient,
      amountIn: amountInBN,
      amountOutMinimum: amountOutMinimum,
    };
    
    console.log('\n--- Swap Params (Multi-hop) ---');
    console.log('path (encoded):', params.path);
    console.log('recipient:', params.recipient);
    console.log('amountIn:', params.amountIn.toString());
    console.log('amountOutMinimum:', params.amountOutMinimum);

    const baseOverrides = {
      value: isNativeIn ? amountInBN : 0,
    };

    // Static call test
    console.log('\n--- Testing Static Call ---');
    try {
      const result = await this.swapRouter.callStatic.exactInput(params, baseOverrides);
      console.log('[Static Call] Success! Expected output:', result.toString());
    } catch (staticError) {
      console.error('[Static Call] FAILED:', staticError.message);
      throw new Error(`Swap would fail: ${staticError.reason || staticError.message}`);
    }

    // Estimate gas
    console.log('\n--- Gas Estimation ---');
    let gasEstimate;
    try {
      gasEstimate = await this.swapRouter.estimateGas.exactInput(params, baseOverrides);
      console.log('Gas estimate:', gasEstimate.toString());
    } catch (gasError) {
      console.error('[Gas] FAILED:', gasError.message);
      throw new Error(`Cannot estimate gas: ${gasError.reason || gasError.message}`);
    }
    
    const gasLimit = gasEstimate.mul(100 + gasBufferPct).div(100);
    console.log('Gas limit (with buffer):', gasLimit.toString());

    // Build overrides
    let overrides;
    if (fee.style === "eip1559") {
      overrides = {
        ...baseOverrides,
        gasLimit,
        maxFeePerGas: fee.maxFeePerGas,
        maxPriorityFeePerGas: fee.maxPriorityFeePerGas,
      };
      this._checkNativeBalanceOrThrow(nativeBalance, gasEstimate, fee.maxFeePerGas, baseOverrides.value);
    } else {
      overrides = {
        ...baseOverrides,
        gasLimit,
        gasPrice: fee.gasPrice,
      };
      this._checkNativeBalanceOrThrow(nativeBalance, gasEstimate, fee.gasPrice, baseOverrides.value);
    }

    // Execute
    console.log('\n--- Executing Multi-hop Swap ---');
    const tx = await this.swapRouter.exactInput(params, overrides);
    console.log('Tx hash:', tx.hash);
    console.log('Waiting for confirmation...');
    
    const receipt = await tx.wait();
    console.log('✅ CONFIRMED!');
    console.log('Block:', receipt.blockNumber);
    console.log('Gas used:', receipt.gasUsed.toString());
    console.log('=== MULTI-HOP SWAP COMPLETE ===\n');
    
    return receipt;
  }
}

// Create swapper instance
const swapper = new UniswapV3Swapper();

export {swapper};

// ============================================
// USAGE EXAMPLE
// ============================================

// Example: Swap USDC -> WETH -> DAI
// Path: [USDC, WETH, DAI]
// Fees: [3000, 3000] (0.3% for each hop)

/*
const { TOKENS } = require('./utils/const.js');
const { swapper } = require('./swap.js');
const { ethers } = require('ethers');

async function multiHopSwapExample() {
  const path = [
    TOKENS.USDC,  // Start token
    TOKENS.WETH,  // Intermediate token
    TOKENS.DAI    // End token
  ];
  
  const fees = [
    3000,  // USDC -> WETH fee tier (0.3%)
    3000   // WETH -> DAI fee tier (0.3%)
  ];
  
  const amountIn = ethers.utils.parseUnits('100', 6); // 100 USDC
  
  const receipt = await swapper.swapExactInputMultihop(
    path,
    fees,
    amountIn,
    {
      amountOutMinimum: 0, // Add slippage protection in production!
      gasBufferPct: 20
    }
  );
  
  console.log('Swap receipt:', receipt);
}
*/