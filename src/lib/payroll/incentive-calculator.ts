import {
  CompensationTier,
  IncentiveMode,
  IncentiveScope,
  PayrollSettings,
} from '@/lib/supabase/types';

export interface TierPresetValues {
  compensationTier: CompensationTier;
  fixedSalary: number;
  incentiveScope: IncentiveScope;
  incentiveMode: IncentiveMode;
  incentiveThreshold: number;
  incentiveBlockSize: number;
  incentivePercentage: number;
  incentiveBlockReward: number | null;
}

export function resolveTierPresetValues(
  tier: CompensationTier,
  settings?: Partial<PayrollSettings> | null
): TierPresetValues {
  switch (tier) {
    case 'management':
      return {
        compensationTier: 'management',
        fixedSalary: Number(settings?.management_default_fixed_salary ?? 20000),
        incentiveScope: 'company',
        incentiveMode: settings?.management_default_mode ?? 'percentage_above_threshold',
        incentiveThreshold: Number(settings?.management_default_threshold ?? 200000),
        incentiveBlockSize: Number(settings?.management_default_block_size ?? 0),
        incentivePercentage: Number(settings?.management_default_percentage ?? 2),
        incentiveBlockReward: null,
      };
    case 'field_option_b':
      return {
        compensationTier: 'field_option_b',
        fixedSalary: Number(settings?.field_option_b_fixed_salary ?? 15000),
        incentiveScope: 'individual',
        incentiveMode: 'percentage_above_threshold',
        incentiveThreshold: Number(settings?.field_option_b_threshold ?? 100000),
        incentiveBlockSize: 0,
        incentivePercentage: Number(settings?.field_option_b_percentage ?? 10),
        incentiveBlockReward: null,
      };
    case 'only_incentive':
      return {
        compensationTier: 'only_incentive',
        fixedSalary: 0,
        incentiveScope: 'individual',
        incentiveMode: 'percentage_above_threshold',
        incentiveThreshold: 0,
        incentiveBlockSize: 0,
        incentivePercentage: Number(settings?.only_incentive_percentage ?? 25),
        incentiveBlockReward: null,
      };
    case 'field_option_a':
    case 'field_staff':
    default:
      return {
        compensationTier: tier === 'field_staff' ? 'field_staff' : 'field_option_a',
        fixedSalary: Number(settings?.field_default_fixed_salary ?? 10000),
        incentiveScope: 'individual',
        incentiveMode: 'percentage_above_threshold',
        incentiveThreshold: Number(settings?.field_default_threshold ?? 50000),
        incentiveBlockSize: 0,
        incentivePercentage: Number(settings?.field_fixed_incentive_percentage ?? 10),
        incentiveBlockReward: null,
      };
  }
}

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

export interface AttendanceDeductionInput {
  lateMarksCount: number;
  earlyLeaveMarksCount: number;
  daysInMonth: number;
  enableDeduction?: boolean;
  lateMarksPerDay?: number;
  earlyMarksPerDay?: number;
}

export interface CompensationCalculationResult {
  fixedSalary: number;
  netFixedSalary: number;
  lateMarksCount: number;
  earlyLeaveMarksCount: number;
  attendanceDeductedDays: number;
  attendanceDeductionAmount: number;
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

export function calculateAttendanceDeduction(
  fixedSalary: number,
  attendance?: AttendanceDeductionInput | null
): {
  lateMarksCount: number;
  earlyLeaveMarksCount: number;
  attendanceDeductedDays: number;
  attendanceDeductionAmount: number;
  netFixedSalary: number;
} {
  const safeFixed = Math.max(0, Math.round(Number(fixedSalary) || 0));
  if (!attendance || attendance.enableDeduction === false) {
    return {
      lateMarksCount: Math.max(0, Math.round(attendance?.lateMarksCount || 0)),
      earlyLeaveMarksCount: Math.max(0, Math.round(attendance?.earlyLeaveMarksCount || 0)),
      attendanceDeductedDays: 0,
      attendanceDeductionAmount: 0,
      netFixedSalary: safeFixed,
    };
  }

  const lateMarksCount = Math.max(0, Math.round(attendance.lateMarksCount || 0));
  const earlyLeaveMarksCount = Math.max(0, Math.round(attendance.earlyLeaveMarksCount || 0));
  const latePerDay = Math.max(1, Math.round(attendance.lateMarksPerDay || 5));
  const earlyPerDay = Math.max(1, Math.round(attendance.earlyMarksPerDay || 5));
  const daysInMonth = Math.max(28, Math.round(attendance.daysInMonth || 30));

  const lateDeductedDays = Math.floor(lateMarksCount / latePerDay);
  const earlyDeductedDays = Math.floor(earlyLeaveMarksCount / earlyPerDay);
  const attendanceDeductedDays = lateDeductedDays + earlyDeductedDays;

  const rawDeduction =
    safeFixed > 0 && attendanceDeductedDays > 0
      ? Math.round((safeFixed / daysInMonth) * attendanceDeductedDays)
      : 0;
  const attendanceDeductionAmount = Math.min(safeFixed, rawDeduction);
  const netFixedSalary = Math.max(0, safeFixed - attendanceDeductionAmount);

  return {
    lateMarksCount,
    earlyLeaveMarksCount,
    attendanceDeductedDays,
    attendanceDeductionAmount,
    netFixedSalary,
  };
}

function formatINRCompact(val: number): string {
  return `₹${Math.round(val).toLocaleString('en-IN')}`;
}

export function getCompensationTierLabel(tier?: CompensationTier | string | null): string {
  switch (tier) {
    case 'management':
      return 'Management';
    case 'field_option_a':
      return 'Field Option A';
    case 'field_option_b':
      return 'Field Option B';
    case 'only_incentive':
      return 'Only Incentive';
    case 'field_staff':
      return 'Field Staff';
    case 'custom':
      return 'Custom Rule';
    default:
      return 'Field Staff';
  }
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
  bonusAdjustment = 0,
  attendance?: AttendanceDeductionInput | null
): CompensationCalculationResult {
  const fixedSalary = Math.max(0, Math.round(Number(rule.fixedSalary) || 0));
  const att = calculateAttendanceDeduction(fixedSalary, attendance);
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
      netFixedSalary: att.netFixedSalary,
      lateMarksCount: att.lateMarksCount,
      earlyLeaveMarksCount: att.earlyLeaveMarksCount,
      attendanceDeductedDays: att.attendanceDeductedDays,
      attendanceDeductionAmount: att.attendanceDeductionAmount,
      applicableBusiness,
      exemptThreshold,
      incentiveEligibleBusiness,
      blockSizeApplied: blockSize,
      completedBlocks,
      rewardPerBlock,
      incentiveRateApplied: percentage,
      incentiveAmount,
      finalTotalAmount: att.netFixedSalary + incentiveAmount + bonus,
      neededForNextMilestone,
      nextMilestoneLabel,
      formulaDescription,
    };
  }

  // Continuous percentage_above_threshold mode (Default for all 3 structures)
  const incentiveAmount = Math.round((incentiveEligibleBusiness * percentage) / 100);
  const neededForNextMilestone =
    applicableBusiness < exemptThreshold ? exemptThreshold - applicableBusiness : 0;

  const nextMilestoneLabel =
    exemptThreshold === 0
      ? `Active from ₹0: ${percentage}% on ${formatINRCompact(incentiveEligibleBusiness)} eligible`
      : neededForNextMilestone > 0
      ? `${formatINRCompact(neededForNextMilestone)} more to unlock ${percentage}% incentive`
      : `Unlocked: ${percentage}% on ${formatINRCompact(incentiveEligibleBusiness)} eligible`;

  const formulaDescription =
    exemptThreshold === 0
      ? `No minimum target — fixed ${percentage}% on all net business`
      : `First ${formatINRCompact(exemptThreshold)} @ ₹0, then ${percentage}% on additional business`;

  return {
    fixedSalary,
    netFixedSalary: att.netFixedSalary,
    lateMarksCount: att.lateMarksCount,
    earlyLeaveMarksCount: att.earlyLeaveMarksCount,
    attendanceDeductedDays: att.attendanceDeductedDays,
    attendanceDeductionAmount: att.attendanceDeductionAmount,
    applicableBusiness,
    exemptThreshold,
    incentiveEligibleBusiness,
    blockSizeApplied: 0,
    completedBlocks: 0,
    rewardPerBlock: 0,
    incentiveRateApplied: percentage,
    incentiveAmount,
    finalTotalAmount: att.netFixedSalary + incentiveAmount + bonus,
    neededForNextMilestone,
    nextMilestoneLabel,
    formulaDescription,
  };
}
