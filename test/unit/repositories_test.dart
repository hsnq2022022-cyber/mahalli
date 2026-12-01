import 'package:flutter_test/flutter_test.dart';
import 'package:mahalli/core/constants/app_constants.dart';
import 'package:mahalli/repositories/business_repository.dart';
import 'package:mahalli/repositories/customer_repository.dart';
import 'package:mahalli/repositories/loyalty_repository.dart';

void main() {
  group('Repositories & Fixtures Tests', () {
    late BusinessRepository businessRepo;
    late LoyaltyRepository loyaltyRepo;
    late CustomerRepository customerRepo;

    setUp(() {
      businessRepo = DemoBusinessRepository();
      loyaltyRepo = DemoLoyaltyRepository();
      customerRepo = DemoCustomerRepository();
    });

    test('BusinessRepository fetches all businesses and filters properly', () async {
      final all = await businessRepo.getBusinesses();
      expect(all.length, greaterThanOrEqualTo(3));

      final milano = await businessRepo.getBusinessById(AppConstants.milanoBusinessId);
      expect(milano, isNotNull);
      expect(milano!.nameEn, equals(AppConstants.milanoCoffeeNameEn));

      final program = await businessRepo.getProgramForBusiness(AppConstants.milanoBusinessId);
      expect(program, isNotNull);
      expect(program!.requiredStamps, equals(AppConstants.milanoRequiredStamps));

      final cafes = await businessRepo.getBusinesses(category: 'Cafes & Coffee');
      expect(cafes.any((b) => b.id == AppConstants.milanoBusinessId), isTrue);

      final searchResults = await businessRepo.getBusinesses(query: 'Milano');
      expect(searchResults.length, equals(1));
      expect(searchResults.first.id, equals(AppConstants.milanoBusinessId));
    });

    test('LoyaltyRepository retrieves customer cards and Milano card with 6/8', () async {
      final cards = await loyaltyRepo.getCustomerCards('user_cust_001');
      expect(cards.length, greaterThanOrEqualTo(2));

      final milanoCard = cards.firstWhere((c) => c.business.id == AppConstants.milanoBusinessId);
      expect(milanoCard.requiredStamps, equals(8));
      expect(milanoCard.earnedStamps, equals(6));
      expect(milanoCard.remainingStamps, equals(2));

      final txs = await loyaltyRepo.getCardTransactions(milanoCard.id);
      expect(txs.length, equals(6));

      final activities = await loyaltyRepo.getActivityHistory('user_cust_001');
      expect(activities.isNotEmpty, isTrue);

      final rewards = await loyaltyRepo.getAvailableRewards('user_cust_001');
      expect(rewards.isNotEmpty, isTrue);
    });

    test('CustomerRepository retrieves demo customer profile', () async {
      final user = await customerRepo.getCurrentUser();
      expect(user, isNotNull);
      expect(user!.isCustomer, isTrue);

      final profile = await customerRepo.getCustomerProfile(user.id);
      expect(profile, isNotNull);
      expect(profile!.totalStampsCollected, equals(38));
    });
  });
}
