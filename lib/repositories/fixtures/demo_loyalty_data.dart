import '../../core/constants/app_constants.dart';
import '../../models/activity_entry.dart';
import '../../models/loyalty_card.dart';
import '../../models/loyalty_membership.dart';
import '../../models/reward.dart';
import '../../models/reward_redemption.dart';
import '../../models/stamp_transaction.dart';
import 'demo_businesses.dart';

class DemoLoyaltyDataFixture {
  /// Milano Coffee Membership & Card (Strict requirement: 8 required, 6 earned, 2 remaining)
  static final LoyaltyMembership milanoMembership = LoyaltyMembership(
    id: 'mem_milano_001',
    customerId: 'user_cust_001',
    businessId: AppConstants.milanoBusinessId,
    programId: 'prog_milano_01',
    joinedAt: DateTime(2026, 2, 10),
    currentStamps: AppConstants.milanoEarnedStamps, // 6
    totalVisits: 6,
  );

  static final LoyaltyCard milanoCard = LoyaltyCard(
    id: 'card_milano_01',
    membershipId: 'mem_milano_001',
    business: DemoBusinessesFixture.milanoCoffee,
    program: DemoBusinessesFixture.milanoProgram, // required: 8
    earnedStamps: AppConstants.milanoEarnedStamps, // 6
    lastStampedAt: DateTime(2026, 11, 12, 16, 45),
    qrData: 'MAHALLI:CARD:MILANO:001:CUSTOMER:SAMI',
  );

  /// Damascus Bakery Card (2 of 6 stamps)
  static final LoyaltyMembership damascusMembership = LoyaltyMembership(
    id: 'mem_damascus_002',
    customerId: 'user_cust_001',
    businessId: 'biz_damascus_02',
    programId: 'prog_damascus_01',
    joinedAt: DateTime(2026, 3, 1),
    currentStamps: 2,
    totalVisits: 2,
  );

  static final LoyaltyCard damascusCard = LoyaltyCard(
    id: 'card_damascus_02',
    membershipId: 'mem_damascus_002',
    business: DemoBusinessesFixture.damascusBakery,
    program: DemoBusinessesFixture.damascusProgram, // required: 6
    earnedStamps: 2,
    lastStampedAt: DateTime(2026, 11, 9, 10, 15),
    qrData: 'MAHALLI:CARD:DAMASCUS:002:CUSTOMER:SAMI',
  );

  /// List of active customer cards
  static List<LoyaltyCard> get customerCards => [
        milanoCard,
        damascusCard,
      ];

  /// Rewards catalog
  static const Reward milanoFreeDrinkReward = Reward(
    id: 'rew_milano_01',
    businessId: AppConstants.milanoBusinessId,
    programId: 'prog_milano_01',
    titleEn: 'Signature Specialty Coffee',
    titleAr: 'مشروب قهوة مختصة مجاناً',
    descriptionEn: 'Any hot or iced specialty coffee beverage, any size.',
    descriptionAr: 'أي مشروب قهوة مختصة ساخنة أو باردة بجميع الأحجام.',
    requiredStamps: 8,
    expiryDays: 30,
    termsEn: 'Valid on dine-in and takeaway at all Milano Coffee branches.',
    termsAr: 'صالح للتناول داخل المقهى أو الطلب الخارجي بجميع فروع ميلانو.',
  );

  static const Reward damascusSweetBoxReward = Reward(
    id: 'rew_damascus_01',
    businessId: 'biz_damascus_02',
    programId: 'prog_damascus_01',
    titleEn: 'Mini Baklava Box',
    titleAr: 'علبة بقلاوة مشكلة مصغرة',
    descriptionEn: 'Assorted artisan pistachio baklava and maamoul.',
    descriptionAr: 'تشكيلة بقلاوة بالفستق ومعمول طازج محضر يومياً.',
    requiredStamps: 6,
    expiryDays: 20,
    termsEn: 'Available daily before 7 PM.',
    termsAr: 'متاح يومياً قبل الساعة 7 مساءً.',
  );

  static List<Reward> get allRewards => [
        milanoFreeDrinkReward,
        damascusSweetBoxReward,
      ];

  /// Stamp history transactions for Milano card
  static List<StampTransaction> get milanoTransactions => [
        StampTransaction(
          id: 'tx_mln_06',
          cardId: 'card_milano_01',
          businessId: AppConstants.milanoBusinessId,
          branchId: 'br_milano_01',
          stampsAdded: 1,
          note: 'Iced Spanish Latte',
          timestamp: DateTime(2026, 11, 12, 16, 45),
        ),
        StampTransaction(
          id: 'tx_mln_05',
          cardId: 'card_milano_01',
          businessId: AppConstants.milanoBusinessId,
          branchId: 'br_milano_01',
          stampsAdded: 1,
          note: 'Cortado & Almond Croissant',
          timestamp: DateTime(2026, 11, 7, 14, 20),
        ),
        StampTransaction(
          id: 'tx_mln_04',
          cardId: 'card_milano_01',
          businessId: AppConstants.milanoBusinessId,
          branchId: 'br_milano_02',
          stampsAdded: 1,
          note: 'V60 Ethiopian Roast',
          timestamp: DateTime(2026, 10, 28, 18, 00),
        ),
        StampTransaction(
          id: 'tx_mln_03',
          cardId: 'card_milano_01',
          businessId: AppConstants.milanoBusinessId,
          branchId: 'br_milano_01',
          stampsAdded: 1,
          note: 'Flat White',
          timestamp: DateTime(2026, 10, 19, 11, 10),
        ),
        StampTransaction(
          id: 'tx_mln_02',
          cardId: 'card_milano_01',
          businessId: AppConstants.milanoBusinessId,
          branchId: 'br_milano_01',
          stampsAdded: 1,
          note: 'Cold Brew Single Origin',
          timestamp: DateTime(2026, 10, 5, 17, 30),
        ),
        StampTransaction(
          id: 'tx_mln_01',
          cardId: 'card_milano_01',
          businessId: AppConstants.milanoBusinessId,
          branchId: 'br_milano_02',
          stampsAdded: 1,
          note: 'Cappuccino Opening Visit',
          timestamp: DateTime(2026, 9, 22, 15, 05),
        ),
      ];

  /// Activity history entries
  static List<ActivityEntry> get recentActivities => [
        ActivityEntry(
          id: 'act_001',
          customerId: 'user_cust_001',
          businessId: AppConstants.milanoBusinessId,
          businessNameEn: 'Milano Coffee',
          businessNameAr: 'ميلانو كوفي',
          type: ActivityType.stampEarned,
          amount: 1,
          timestamp: DateTime(2026, 11, 12, 16, 45),
          details: 'Al-Mansour Branch • Stamp #6 recorded',
        ),
        ActivityEntry(
          id: 'act_002',
          customerId: 'user_cust_001',
          businessId: 'biz_damascus_02',
          businessNameEn: 'Damascus Sweet Bakery',
          businessNameAr: 'مخبز وحلويات دمشق',
          type: ActivityType.stampEarned,
          amount: 1,
          timestamp: DateTime(2026, 11, 9, 10, 15),
          details: 'Zayouna Branch • Stamp #2 recorded',
        ),
        ActivityEntry(
          id: 'act_003',
          customerId: 'user_cust_001',
          businessId: AppConstants.milanoBusinessId,
          businessNameEn: 'Milano Coffee',
          businessNameAr: 'ميلانو كوفي',
          type: ActivityType.stampEarned,
          amount: 1,
          timestamp: DateTime(2026, 11, 7, 14, 20),
          details: 'Al-Mansour Branch • Stamp #5 recorded',
        ),
        ActivityEntry(
          id: 'act_004',
          customerId: 'user_cust_001',
          businessId: 'biz_cedar_03',
          businessNameEn: 'Cedar Roastery & Grill',
          businessNameAr: 'شواية ومطعم الأرز',
          type: ActivityType.cardJoined,
          amount: 0,
          timestamp: DateTime(2026, 10, 30, 20, 15),
          details: 'Joined Feast Club Pass program',
        ),
      ];
}
