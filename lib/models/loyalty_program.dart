class LoyaltyProgram {
  final String id;
  final String businessId;
  final String titleEn;
  final String titleAr;
  final String descriptionEn;
  final String descriptionAr;
  final int requiredStamps;
  final String rewardDescriptionEn;
  final String rewardDescriptionAr;
  final String stampIconName;

  const LoyaltyProgram({
    required this.id,
    required this.businessId,
    required this.titleEn,
    required this.titleAr,
    required this.descriptionEn,
    required this.descriptionAr,
    required this.requiredStamps,
    required this.rewardDescriptionEn,
    required this.rewardDescriptionAr,
    this.stampIconName = 'coffee',
  });

  String localizedTitle(bool isArabic) => isArabic ? titleAr : titleEn;
  String localizedDescription(bool isArabic) => isArabic ? descriptionAr : descriptionEn;
  String localizedReward(bool isArabic) => isArabic ? rewardDescriptionAr : rewardDescriptionEn;
}
