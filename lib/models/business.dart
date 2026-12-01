import 'business_branch.dart';

class Business {
  final String id;
  final String nameEn;
  final String nameAr;
  final String categoryEn;
  final String categoryAr;
  final String descriptionEn;
  final String descriptionAr;
  final String logoEmoji;
  final double rating;
  final int reviewCount;
  final List<BusinessBranch> branches;

  const Business({
    required this.id,
    required this.nameEn,
    required this.nameAr,
    required this.categoryEn,
    required this.categoryAr,
    required this.descriptionEn,
    required this.descriptionAr,
    required this.logoEmoji,
    required this.rating,
    required this.reviewCount,
    required this.branches,
  });

  String localizedName(bool isArabic) => isArabic ? nameAr : nameEn;
  String localizedCategory(bool isArabic) => isArabic ? categoryAr : categoryEn;
  String localizedDescription(bool isArabic) => isArabic ? descriptionAr : descriptionEn;
}
