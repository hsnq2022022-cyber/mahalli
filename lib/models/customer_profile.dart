class CustomerProfile {
  final String userId;
  final String displayName;
  final String tier;
  final DateTime memberSince;
  final int totalStampsCollected;
  final int totalRewardsRedeemed;

  const CustomerProfile({
    required this.userId,
    required this.displayName,
    required this.tier,
    required this.memberSince,
    this.totalStampsCollected = 0,
    this.totalRewardsRedeemed = 0,
  });
}
