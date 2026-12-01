enum RedemptionStatus {
  available,
  redeemed,
  expired,
}

class RewardRedemption {
  final String id;
  final String rewardId;
  final String customerId;
  final String businessId;
  final DateTime redeemedAt;
  final RedemptionStatus status;
  final String redemptionCode;

  const RewardRedemption({
    required this.id,
    required this.rewardId,
    required this.customerId,
    required this.businessId,
    required this.redeemedAt,
    required this.status,
    required this.redemptionCode,
  });

  bool get isClaimed => status == RedemptionStatus.redeemed;
}
