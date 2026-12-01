enum ActivityType {
  stampEarned,
  rewardRedeemed,
  cardJoined,
}

class ActivityEntry {
  final String id;
  final String customerId;
  final String businessId;
  final String businessNameEn;
  final String businessNameAr;
  final ActivityType type;
  final int amount;
  final DateTime timestamp;
  final String details;

  const ActivityEntry({
    required this.id,
    required this.customerId,
    required this.businessId,
    required this.businessNameEn,
    required this.businessNameAr,
    required this.type,
    required this.amount,
    required this.timestamp,
    required this.details,
  });

  String localizedBusinessName(bool isArabic) =>
      isArabic ? businessNameAr : businessNameEn;
}
