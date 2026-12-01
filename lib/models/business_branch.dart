class BusinessBranch {
  final String id;
  final String businessId;
  final String nameEn;
  final String nameAr;
  final String addressEn;
  final String addressAr;
  final String city;
  final String phone;
  final double latitude;
  final double longitude;

  const BusinessBranch({
    required this.id,
    required this.businessId,
    required this.nameEn,
    required this.nameAr,
    required this.addressEn,
    required this.addressAr,
    required this.city,
    required this.phone,
    required this.latitude,
    required this.longitude,
  });

  String localizedName(bool isArabic) => isArabic ? nameAr : nameEn;
  String localizedAddress(bool isArabic) => isArabic ? addressAr : addressEn;
}
