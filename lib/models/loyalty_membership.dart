class LoyaltyMembership {
  final String id;
  final String customerId;
  final String businessId;
  final String programId;
  final DateTime joinedAt;
  final int currentStamps;
  final int totalVisits;

  const LoyaltyMembership({
    required this.id,
    required this.customerId,
    required this.businessId,
    required this.programId,
    required this.joinedAt,
    required this.currentStamps,
    this.totalVisits = 0,
  });

  LoyaltyMembership copyWith({
    int? currentStamps,
    int? totalVisits,
  }) {
    return LoyaltyMembership(
      id: id,
      customerId: customerId,
      businessId: businessId,
      programId: programId,
      joinedAt: joinedAt,
      currentStamps: currentStamps ?? this.currentStamps,
      totalVisits: totalVisits ?? this.totalVisits,
    );
  }
}
