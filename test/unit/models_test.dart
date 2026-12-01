import 'package:flutter_test/flutter_test.dart';
import 'package:mahalli/models/activity_entry.dart';
import 'package:mahalli/models/business.dart';
import 'package:mahalli/models/business_branch.dart';
import 'package:mahalli/models/customer_profile.dart';
import 'package:mahalli/models/loyalty_membership.dart';
import 'package:mahalli/models/loyalty_program.dart';
import 'package:mahalli/models/merchant_profile.dart';
import 'package:mahalli/models/reward.dart';
import 'package:mahalli/models/reward_redemption.dart';
import 'package:mahalli/models/stamp_transaction.dart';
import 'package:mahalli/models/user.dart';

void main() {
  group('Structured Models Integrity Tests', () {
    test('User model roles and getters', () {
      final customer = User(
        id: 'u1',
        name: 'Sami',
        email: 'sami@example.com',
        phone: '123456',
        role: UserRole.customer,
        createdAt: DateTime(2026, 1, 1),
      );
      expect(customer.isCustomer, isTrue);
      expect(customer.isMerchant, isFalse);

      final merchant = User(
        id: 'u2',
        name: 'Tariq',
        email: 'tariq@example.com',
        phone: '654321',
        role: UserRole.merchant,
        createdAt: DateTime(2026, 1, 1),
      );
      expect(merchant.isCustomer, isFalse);
      expect(merchant.isMerchant, isTrue);
    });

    test('CustomerProfile and MerchantProfile fields', () {
      final custProfile = CustomerProfile(
        userId: 'u1',
        displayName: 'Sami Al-Mansoor',
        tier: 'Gold',
        memberSince: DateTime(2026, 1, 1),
        totalStampsCollected: 38,
        totalRewardsRedeemed: 4,
      );
      expect(custProfile.totalStampsCollected, equals(38));

      const merchProfile = MerchantProfile(
        userId: 'u2',
        businessId: 'biz_01',
        roleTitle: 'Store Owner',
        isVerified: true,
      );
      expect(merchProfile.isVerified, isTrue);
      expect(merchProfile.businessId, equals('biz_01'));
    });

    test('Business and BusinessBranch bilingual localization', () {
      const branch = BusinessBranch(
        id: 'br_01',
        businessId: 'biz_01',
        nameEn: 'Main Branch',
        nameAr: 'الفرع الرئيسي',
        addressEn: 'Airport Road',
        addressAr: 'شارع المطار',
        city: 'Baghdad',
        phone: '123456',
        latitude: 33.3,
        longitude: 44.4,
      );
      expect(branch.localizedName(false), equals('Main Branch'));
      expect(branch.localizedName(true), equals('الفرع الرئيسي'));
      expect(branch.localizedAddress(false), equals('Airport Road'));
      expect(branch.localizedAddress(true), equals('شارع المطار'));

      const business = Business(
        id: 'biz_01',
        nameEn: 'Milano Coffee',
        nameAr: 'ميلانو كوفي',
        categoryEn: 'Cafes',
        categoryAr: 'مقاهي',
        descriptionEn: 'Coffee place',
        descriptionAr: 'مكان للقهوة',
        logoEmoji: '☕',
        rating: 4.9,
        reviewCount: 100,
        branches: [branch],
      );
      expect(business.localizedName(false), equals('Milano Coffee'));
      expect(business.localizedName(true), equals('ميلانو كوفي'));
      expect(business.localizedCategory(false), equals('Cafes'));
      expect(business.localizedCategory(true), equals('مقاهي'));
    });

    test('LoyaltyProgram and LoyaltyMembership models', () {
      const program = LoyaltyProgram(
        id: 'prog_01',
        businessId: 'biz_01',
        titleEn: 'Stamp Program',
        titleAr: 'برنامج الأختام',
        descriptionEn: 'Collect stamps',
        descriptionAr: 'اجمع الأختام',
        requiredStamps: 8,
        rewardDescriptionEn: 'Free Coffee',
        rewardDescriptionAr: 'قهوة مجانية',
      );
      expect(program.requiredStamps, equals(8));
      expect(program.localizedTitle(true), equals('برنامج الأختام'));

      final membership = LoyaltyMembership(
        id: 'mem_01',
        customerId: 'u1',
        businessId: 'biz_01',
        programId: 'prog_01',
        joinedAt: DateTime(2026, 1, 1),
        currentStamps: 6,
        totalVisits: 6,
      );
      final updated = membership.copyWith(currentStamps: 7);
      expect(updated.currentStamps, equals(7));
      expect(updated.totalVisits, equals(6));
    });

    test('StampTransaction, Reward, RewardRedemption, ActivityEntry', () {
      final tx = StampTransaction(
        id: 'tx_01',
        cardId: 'card_01',
        businessId: 'biz_01',
        branchId: 'br_01',
        stampsAdded: 1,
        note: 'Latte',
        timestamp: DateTime(2026, 11, 1),
      );
      expect(tx.stampsAdded, equals(1));

      const reward = Reward(
        id: 'rew_01',
        businessId: 'biz_01',
        programId: 'prog_01',
        titleEn: 'Free Latte',
        titleAr: 'لاتيه مجاني',
        descriptionEn: 'Any size',
        descriptionAr: 'أي حجم',
        requiredStamps: 8,
        termsEn: 'Dine-in only',
        termsAr: 'داخل المقهى فقط',
      );
      expect(reward.requiredStamps, equals(8));

      final redemption = RewardRedemption(
        id: 'red_01',
        rewardId: 'rew_01',
        customerId: 'u1',
        businessId: 'biz_01',
        redeemedAt: DateTime(2026, 11, 1),
        status: RedemptionStatus.available,
        redemptionCode: 'CODE123',
      );
      expect(redemption.isClaimed, isFalse);

      final act = ActivityEntry(
        id: 'act_01',
        customerId: 'u1',
        businessId: 'biz_01',
        businessNameEn: 'Milano Coffee',
        businessNameAr: 'ميلانو كوفي',
        type: ActivityType.stampEarned,
        amount: 1,
        timestamp: DateTime(2026, 11, 1),
        details: 'Stamp #6',
      );
      expect(act.localizedBusinessName(false), equals('Milano Coffee'));
      expect(act.localizedBusinessName(true), equals('ميلانو كوفي'));
    });
  });
}
