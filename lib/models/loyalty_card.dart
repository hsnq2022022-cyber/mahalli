import 'dart:math';
import 'business.dart';
import 'loyalty_program.dart';

class LoyaltyCard {
  final String id;
  final String membershipId;
  final Business business;
  final LoyaltyProgram program;
  final int earnedStamps;
  final DateTime lastStampedAt;
  final String qrData;

  const LoyaltyCard({
    required this.id,
    required this.membershipId,
    required this.business,
    required this.program,
    required this.earnedStamps,
    required this.lastStampedAt,
    required this.qrData,
  });

  /// Total stamps required for a reward from the business program.
  int get requiredStamps => program.requiredStamps;

  /// Remaining stamps needed to reach or exceed the reward threshold.
  int get remainingStamps => max(0, requiredStamps - earnedStamps);

  /// Progress ratio clamped between 0.0 and 1.0.
  double get progressRatio {
    if (requiredStamps <= 0) return 0.0;
    return (earnedStamps / requiredStamps).clamp(0.0, 1.0);
  }

  /// True if customer has met or exceeded the required stamp threshold.
  bool get isRewardEligible => earnedStamps >= requiredStamps;

  /// Filled stamp slots count for rendering widgets.
  int get filledSlotsCount => earnedStamps.clamp(0, requiredStamps);

  /// Empty stamp slots count for rendering widgets.
  int get emptySlotsCount => remainingStamps;
}
