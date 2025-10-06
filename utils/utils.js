
import { ethers } from "ethers";

export function fromReadableAmount(amount, decimals) {
  return ethers.utils.parseUnits(amount.toString(), decimals);
}

export function toReadableAmount(amount, decimals) {
  return ethers.utils.formatUnits(amount, decimals);
}

export function toWei(amount, decimals = 18) {
    return ethers.utils.parseUnits(amount.toString(), decimals);
  }

export function fromWei(amountWei, decimals = 18) {
    return ethers.utils.formatUnits(amountWei, decimals);
  }