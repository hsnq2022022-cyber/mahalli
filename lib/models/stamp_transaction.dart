class StampTransaction {
  final String id;
  final String cardId;
  final String businessId;
  final String branchId;
  final int stampsAdded;
  final String note;
  final DateTime timestamp;

  const StampTransaction({
    required this.id,
    required this.cardId,
    required this.businessId,
    required this.branchId,
    required this.stampsAdded,
    required this.note,
    required this.timestamp,
  });
}
