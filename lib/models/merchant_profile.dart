class MerchantProfile {
  final String userId;
  final String businessId;
  final String roleTitle;
  final bool isVerified;

  const MerchantProfile({
    required this.userId,
    required this.businessId,
    required this.roleTitle,
    this.isVerified = false,
  });
}
