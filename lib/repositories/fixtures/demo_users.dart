import '../../models/user.dart';
import '../../models/customer_profile.dart';
import '../../models/merchant_profile.dart';

class DemoUsersFixture {
  static final User demoCustomerUser = User(
    id: 'user_cust_001',
    name: 'Sami Al-Mansoor',
    email: 'sami.mansoor@example.com',
    phone: '+964 770 123 4567',
    role: UserRole.customer,
    createdAt: DateTime(2026, 1, 15),
  );

  static final CustomerProfile demoCustomerProfile = CustomerProfile(
    userId: 'user_cust_001',
    displayName: 'Sami Al-Mansoor',
    tier: 'Gold Local Explorer',
    memberSince: DateTime(2026, 1, 15),
    totalStampsCollected: 38,
    totalRewardsRedeemed: 4,
  );

  static final User demoMerchantUser = User(
    id: 'user_merch_001',
    name: 'Tariq Al-Milano',
    email: 'tariq@milanocoffee.iq',
    phone: '+964 780 987 6543',
    role: UserRole.merchant,
    createdAt: DateTime(2025, 6, 1),
  );

  static const MerchantProfile demoMerchantProfile = MerchantProfile(
    userId: 'user_merch_001',
    businessId: 'biz_milano_01',
    roleTitle: 'Store Owner',
    isVerified: true,
  );
}
