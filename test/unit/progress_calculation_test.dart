import 'package:flutter_test/flutter_test.dart';
import 'package:mahalli/models/business.dart';
import 'package:mahalli/models/business_branch.dart';
import 'package:mahalli/models/loyalty_card.dart';
import 'package:mahalli/models/loyalty_program.dart';

void main() {
  group('Loyalty Stamp Progress Calculation Tests', () {
    const dummyBusiness = Business(
      id: 'biz_test',
      nameEn: 'Test Business',
      nameAr: 'متجر تجريبي',
      categoryEn: 'Cafes',
      categoryAr: 'مقاهي',
      descriptionEn: 'Test',
      descriptionAr: 'تجربة',
      logoEmoji: '☕',
      rating: 5.0,
      reviewCount: 10,
      branches: [],
    );

    LoyaltyCard createTestCard({
      required int requiredStamps,
      required int earnedStamps,
    }) {
      return LoyaltyCard(
        id: 'card_test',
        membershipId: 'mem_test',
        business: dummyBusiness,
        program: LoyaltyProgram(
          id: 'prog_test',
          businessId: 'biz_test',
          titleEn: 'Test Program',
          titleAr: 'برنامج تجريبي',
          descriptionEn: 'Earn stamps',
          descriptionAr: 'اجمع الأختام',
          requiredStamps: requiredStamps,
          rewardDescriptionEn: 'Free item',
          rewardDescriptionAr: 'منتج مجاني',
        ),
        earnedStamps: earnedStamps,
        lastStampedAt: DateTime.now(),
        qrData: 'QR_TEST',
      );
    }

    test('Milano Coffee required case: 6 earned of 8 required', () {
      final card = createTestCard(requiredStamps: 8, earnedStamps: 6);

      expect(card.requiredStamps, equals(8));
      expect(card.earnedStamps, equals(6));
      expect(card.remainingStamps, equals(2));
      expect(card.progressRatio, closeTo(0.75, 0.001));
      expect(card.isRewardEligible, isFalse);
      expect(card.filledSlotsCount, equals(6));
      expect(card.emptySlotsCount, equals(2));
    });

    test('Fresh start case: 0 earned of 5 required', () {
      final card = createTestCard(requiredStamps: 5, earnedStamps: 0);

      expect(card.requiredStamps, equals(5));
      expect(card.earnedStamps, equals(0));
      expect(card.remainingStamps, equals(5));
      expect(card.progressRatio, equals(0.0));
      expect(card.isRewardEligible, isFalse);
      expect(card.filledSlotsCount, equals(0));
      expect(card.emptySlotsCount, equals(5));
    });

    test('Complete threshold case: 5 earned of 5 required', () {
      final card = createTestCard(requiredStamps: 5, earnedStamps: 5);

      expect(card.requiredStamps, equals(5));
      expect(card.earnedStamps, equals(5));
      expect(card.remainingStamps, equals(0));
      expect(card.progressRatio, equals(1.0));
      expect(card.isRewardEligible, isTrue);
      expect(card.filledSlotsCount, equals(5));
      expect(card.emptySlotsCount, equals(0));
    });

    test('Reward eligibility at and above threshold', () {
      // Exactly at threshold
      final cardExact = createTestCard(requiredStamps: 8, earnedStamps: 8);
      expect(cardExact.isRewardEligible, isTrue);
      expect(cardExact.remainingStamps, equals(0));

      // Over threshold (e.g. surplus stamps before reset)
      final cardSurplus = createTestCard(requiredStamps: 8, earnedStamps: 9);
      expect(cardSurplus.isRewardEligible, isTrue);
      expect(cardSurplus.remainingStamps, equals(0));
      expect(cardSurplus.progressRatio, equals(1.0)); // clamped to 1.0
    });

    test('Reward not eligible below threshold', () {
      final card7 = createTestCard(requiredStamps: 8, earnedStamps: 7);
      expect(card7.isRewardEligible, isFalse);
      expect(card7.remainingStamps, equals(1));

      final card1 = createTestCard(requiredStamps: 8, earnedStamps: 1);
      expect(card1.isRewardEligible, isFalse);
      expect(card1.remainingStamps, equals(7));
    });

    test('Dynamic non-hardcoded stamp counts (e.g. 10 and 12)', () {
      final card10 = createTestCard(requiredStamps: 10, earnedStamps: 4);
      expect(card10.requiredStamps, equals(10));
      expect(card10.remainingStamps, equals(6));
      expect(card10.progressRatio, closeTo(0.40, 0.001));

      final card12 = createTestCard(requiredStamps: 12, earnedStamps: 12);
      expect(card12.requiredStamps, equals(12));
      expect(card12.remainingStamps, equals(0));
      expect(card12.isRewardEligible, isTrue);
    });
  });
}
