class Reward {
  final String id;
  final String businessId;
  final String programId;
  final String titleEn;
  final String titleAr;
  final String descriptionEn;
  final String descriptionAr;
  final int requiredStamps;
  final int expiryDays;
  final String termsEn;
  final String termsAr;

  const Reward({
    required this.id,
    required this.businessId,
    required this.programId,
    required this.titleEn,
    required this.titleAr,
    required this.descriptionEn,
    required this.descriptionAr,
    required this.requiredStamps,
    this.expiryDays = 30,
    required this.termsEn,
    required this.termsAr,
  });

  String localizedTitle(bool isArabic) => isArabic ? titleAr : titleEn;
  String localizedDescription(bool isArabic) => isArabic ? descriptionAr : descriptionEn;
  String localizedTerms(bool isArabic) => isArabic ? termsAr : termsEn;
}
