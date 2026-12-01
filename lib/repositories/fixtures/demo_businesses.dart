import '../../models/business.dart';
import '../../models/business_branch.dart';
import '../../models/loyalty_program.dart';
import '../../core/constants/app_constants.dart';

class DemoBusinessesFixture {
  static const BusinessBranch milanoBranchMain = BusinessBranch(
    id: 'br_milano_01',
    businessId: AppConstants.milanoBusinessId,
    nameEn: 'Al-Mansour Main Branch',
    nameAr: 'فرع المنصور الرئيسي',
    addressEn: '14th Ramadan St, Al-Mansour',
    addressAr: 'شارع 14 رمضان، المنصور',
    city: 'Baghdad',
    phone: '+964 770 111 2233',
    latitude: 33.3128,
    longitude: 44.3615,
  );

  static const BusinessBranch milanoBranchKarrada = BusinessBranch(
    id: 'br_milano_02',
    businessId: AppConstants.milanoBusinessId,
    nameEn: 'Karrada Branch',
    nameAr: 'فرع الكرادة',
    addressEn: 'Arasat Al-Hindia, Karrada',
    addressAr: 'عرصات الهندية، الكرادة',
    city: 'Baghdad',
    phone: '+964 770 111 2244',
    latitude: 33.3005,
    longitude: 44.4312,
  );

  static const Business milanoCoffee = Business(
    id: AppConstants.milanoBusinessId,
    nameEn: AppConstants.milanoCoffeeNameEn,
    nameAr: AppConstants.milanoCoffeeNameAr,
    categoryEn: 'Cafes & Coffee',
    categoryAr: 'مقاهي وقهوة',
    descriptionEn:
        'Artisanal Italian espresso, single-origin pour-overs, and handcrafted pastries in a warm community space.',
    descriptionAr:
        'إسبريسو إيطالي فاخر، ومشروبات قهوة مختصة، ومخبوزات طازجة في أجواء دافئة ومميزة.',
    logoEmoji: '☕',
    rating: 4.9,
    reviewCount: 312,
    branches: [milanoBranchMain, milanoBranchKarrada],
  );

  static const LoyaltyProgram milanoProgram = LoyaltyProgram(
    id: 'prog_milano_01',
    businessId: AppConstants.milanoBusinessId,
    titleEn: AppConstants.milanoProgramTitleEn,
    titleAr: AppConstants.milanoProgramTitleAr,
    descriptionEn: 'Earn 1 stamp with every qualifying drink purchase.',
    descriptionAr: 'احصل على ختم واحد مع كل مشروب مؤهل تشتريه.',
    requiredStamps: AppConstants.milanoRequiredStamps, // 8 stamps!
    rewardDescriptionEn: 'Free signature specialty drink of your choice',
    rewardDescriptionAr: 'مشروب مميز مجاني من اختيارك',
    stampIconName: 'coffee',
  );

  static const Business damascusBakery = Business(
    id: 'biz_damascus_02',
    nameEn: 'Damascus Sweet Bakery',
    nameAr: 'مخبز وحلويات دمشق',
    categoryEn: 'Bakeries & Desserts',
    categoryAr: 'مخابز وحلويات',
    descriptionEn:
        'Traditional baklava, artisan sourdough, and Middle Eastern breakfast delicacies baked fresh daily.',
    descriptionAr:
        'بقلاوة شامية أصيلة، خبز طازج على الطريقة التقليدية، وحلويات يومية محضرة بأعلى جودة.',
    logoEmoji: '🥐',
    rating: 4.8,
    reviewCount: 198,
    branches: [
      BusinessBranch(
        id: 'br_damascus_01',
        businessId: 'biz_damascus_02',
        nameEn: 'Zayouna Branch',
        nameAr: 'فرع زيونة',
        addressEn: 'Al-Rubaie Street',
        addressAr: 'شارع الربيعي',
        city: 'Baghdad',
        phone: '+964 771 222 3344',
        latitude: 33.3289,
        longitude: 44.4421,
      ),
    ],
  );

  static const LoyaltyProgram damascusProgram = LoyaltyProgram(
    id: 'prog_damascus_01',
    businessId: 'biz_damascus_02',
    titleEn: 'Morning Baker Rewards',
    titleAr: 'مكافآت خباز الصباح',
    descriptionEn: 'Collect 6 stamps on morning bakery orders.',
    descriptionAr: 'اجمع 6 أختام مع كل طلب صباحي من المخبز.',
    requiredStamps: 6,
    rewardDescriptionEn: 'Free box of mixed mini sweets',
    rewardDescriptionAr: 'علبة حلويات مشكلة صغيرة مجاناً',
    stampIconName: 'bakery',
  );

  static const Business cedarGrill = Business(
    id: 'biz_cedar_03',
    nameEn: 'Cedar Roastery & Grill',
    nameAr: 'شواية ومطعم الأرز',
    categoryEn: 'Restaurants',
    categoryAr: 'مطاعم',
    descriptionEn:
        'Authentic charcoal grilled meats, fresh mezze platters, and familial Lebanese-Iraqi hospitality.',
    descriptionAr:
        'مشاوي فحم أصيلة، أطباق مقبلات شرقية طازجة، وضيافة عائلية بطابع مميز.',
    logoEmoji: '🍖',
    rating: 4.7,
    reviewCount: 245,
    branches: [
      BusinessBranch(
        id: 'br_cedar_01',
        businessId: 'biz_cedar_03',
        nameEn: 'Jadriya Riverfront',
        nameAr: 'واجهة الجادرية النهرية',
        addressEn: 'University Bridge St',
        addressAr: 'شارع جسر الجامعة',
        city: 'Baghdad',
        phone: '+964 772 333 4455',
        latitude: 33.2751,
        longitude: 44.3802,
      ),
    ],
  );

  static const LoyaltyProgram cedarProgram = LoyaltyProgram(
    id: 'prog_cedar_01',
    businessId: 'biz_cedar_03',
    titleEn: 'Feast Club Pass',
    titleAr: 'بطاقة نادي الولائم',
    descriptionEn: 'Collect 10 stamps on dine-in meals above 15,000 IQD.',
    descriptionAr: 'اجمع 10 أختام للوجبات العائلية لتناول الطعام.',
    requiredStamps: 10,
    rewardDescriptionEn: 'Complimentary premium mezze platter & dessert',
    rewardDescriptionAr: 'طبق مقبلات فاخر مجاني مع الحلوى',
    stampIconName: 'grill',
  );

  static List<Business> get allBusinesses => [
        milanoCoffee,
        damascusBakery,
        cedarGrill,
      ];

  static List<LoyaltyProgram> get allPrograms => [
        milanoProgram,
        damascusProgram,
        cedarProgram,
      ];
}
