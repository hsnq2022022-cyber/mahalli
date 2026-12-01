import '../models/activity_entry.dart';
import '../models/loyalty_card.dart';
import '../models/reward.dart';
import '../models/stamp_transaction.dart';
import 'fixtures/demo_loyalty_data.dart';

abstract class LoyaltyRepository {
  Future<List<LoyaltyCard>> getCustomerCards(String customerId);
  Future<LoyaltyCard?> getCardById(String cardId);
  Future<List<Reward>> getAvailableRewards(String customerId);
  Future<List<StampTransaction>> getCardTransactions(String cardId);
  Future<List<ActivityEntry>> getActivityHistory(String customerId);
}

class DemoLoyaltyRepository implements LoyaltyRepository {
  @override
  Future<List<LoyaltyCard>> getCustomerCards(String customerId) async {
    return List.from(DemoLoyaltyDataFixture.customerCards);
  }

  @override
  Future<LoyaltyCard?> getCardById(String cardId) async {
    try {
      return DemoLoyaltyDataFixture.customerCards.firstWhere((c) => c.id == cardId);
    } catch (_) {
      return null;
    }
  }

  @override
  Future<List<Reward>> getAvailableRewards(String customerId) async {
    return List.from(DemoLoyaltyDataFixture.allRewards);
  }

  @override
  Future<List<StampTransaction>> getCardTransactions(String cardId) async {
    if (cardId == DemoLoyaltyDataFixture.milanoCard.id) {
      return List.from(DemoLoyaltyDataFixture.milanoTransactions);
    }
    return [];
  }

  @override
  Future<List<ActivityEntry>> getActivityHistory(String customerId) async {
    return List.from(DemoLoyaltyDataFixture.recentActivities);
  }
}
