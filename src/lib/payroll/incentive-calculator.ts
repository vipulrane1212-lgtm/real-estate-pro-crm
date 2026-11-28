import { CompensationTier, IncentiveMode, IncentiveScope } from '@/lib/supabase/types';

export interface IncentiveRuleInput {
  compensationTier: CompensationTier;
  fixedSalary: number;
  incentiveScope: IncentiveScope;
  incentiveMode: IncentiveMode;
  threshold: number;
  blockSize: number;
  percentage: number;
  blockReward?: number | null;
}

export interface CompensationCalculationResult {
  fixedSalary: number;
  applicableBusiness: number;
  exemptThreshold: number;
  incentiveEligibleBusiness: number;
  blockSizeApplied: number;
  completedBlocks: number;
  rewardPerBlock: number;
  incentiveRateApplied: number;
  incentiveAmount: number;
  finalTotalAmount: number;
  neededForNextMilestone: number;
  nextMilestoneLabel: string;
  formulaDescription: string;
}

function formatINRCompact(val: number): string {
  return `₹${Math.round(val).toLocaleString('en-IN')}`;
}

/**
 * Pure compensation & threshold calculation engine:
 * - completed_blocks: Pays only per FULL completed block above exemptThreshold
 *   (e.g. exempt ₹1,00,000 + 3% [₹3,000] per completed ₹1,00,000 block).
 *   Partial progress inside the next block shows exact remaining ₹ needed.
 * - percentage_above_threshold: Pays fixed % on every ₹ above exemptThreshold
 *   (e.g. Field Staff: exempt ₹50,000 + fixed 10% above ₹50,000).
 */
export function calculateEmployeeCompensation(
  rule: IncentiveRuleInput,
  individualBusiness: number,
  companyBusiness: number,
  bonusAdjustment = 0
): CompensationCalculationResult {
  const fixedSalary = Math.max(0, Math.round(Number(rule.fixedSalary) || 0));
  const indBiz = Math.max(0, Math.round(Number(individualBusiness) || 0));
  const compBiz = Math.max(0, Math.round(Number(companyBusiness) || 0));
  const applicableBusiness = rule.incentiveScope === 'company' ? compBiz : indBiz;

  const exemptThreshold = Math.max(0, Math.round(Number(rule.threshold) || 0));
  const incentiveEligibleBusiness = Math.max(0, applicableBusiness - exemptThreshold);
  const percentage = Math.max(0, Number(rule.percentage) || 0);
  const bonus = Math.round(Number(bonusAdjustment) || 0);

  if (rule.incentiveMode === 'completed_blocks') {
    const blockSize = rule.blockSize > 0 ? Math.round(Number(rule.blockSize)) : 100000;
    const rewardPerBlock =
      rule.blockReward !== undefined && rule.blockReward !== null && Number(rule.blockReward) > 0
        ? Math.round(Number(rule.blockReward))
        : Math.round((blockSize * percentage) / 100);

    const completedBlocks = Math.floor(incentiveEligibleBusiness / blockSize);
    const incentiveAmount = completedBlocks * rewardPerBlock;
    const remainderInBlock = incentiveEligibleBusiness % blockSize;

    let neededForNextMilestone = 0;
    if (applicableBusiness < exemptThreshold) {
      neededForNextMilestone = exemptThreshold - applicableBusiness + blockSize;
    } else {
      neededForNextMilestone = blockSize - remainderInBlock;
    }

    const nextMilestoneLabel =
      applicableBusiness < exemptThreshold
        ? `Cross ${formatINRCompact(exemptThreshold)} + ${formatINRCompact(blockSize)} block (${formatINRCompact(neededForNextMilestone)} needed) for ${formatINRCompact(rewardPerBlock)}`
        : `${formatINRCompact(neededForNextMilestone)} more for next ${formatINRCompact(blockSize)} block (+${formatINRCompact(rewardPerBlock)})`;

    const formulaDescription = `First ${formatINRCompact(exemptThreshold)} @ ₹0, then ${percentage}% (${formatINRCompact(rewardPerBlock)}) per completed ${formatINRCompact(blockSize)} block`;

    return {
      fixedSalary,
      applicableBusiness,
      exemptThreshold,
      incentiveEligibleBusiness,
      blockSizeApplied: blockSize,
      completedBlocks,
      rewardPerBlock,
      incentiveRateApplied: percentage,
      incentiveAmount,
      finalTotalAmount: fixedSalary + incentiveAmount + bonus,
      neededForNextMilestone,
      nextMilestoneLabel,
      formulaDescription,
    };
  }

  // Continuous percentage_above_threshold mode (Field Employees default)
  const incentiveAmount = Math.round((incentiveEligibleBusiness * percentage) / 100);
  const neededForNextMilestone =
    applicableBusiness < exemptThreshold ? exemptThreshold - applicableBusiness : 0;

  const nextMilestoneLabel =
    neededForNextMilestone > 0
      ? `${formatINRCompact(neededForNextMilestone)} more to unlock ${percentage}% incentive`
      : `Unlocked: ${percentage}% on ${formatINRCompact(incentiveEligibleBusiness)} eligible`;

  const formulaDescription = `First ${formatINRCompact(exemptThreshold)} @ ₹0, then ${percentage}% on additional business`;

  return {
    fixedSalary,
    applicableBusiness,
    exemptThreshold,
    incentiveEligibleBusiness,
    blockSizeApplied: 0,
    completedBlocks: 0,
    rewardPerBlock: 0,
    incentiveRateApplied: percentage,
    incentiveAmount,
    finalTotalAmount: fixedSalary + incentiveAmount + bonus,
    neededForNextMilestone,
    nextMilestoneLabel,
    formulaDescription,
  };
}
