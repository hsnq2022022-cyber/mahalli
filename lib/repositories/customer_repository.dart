import '../models/customer_profile.dart';
import '../models/user.dart';
import 'fixtures/demo_users.dart';

abstract class CustomerRepository {
  Future<User?> getCurrentUser();
  Future<CustomerProfile?> getCustomerProfile(String userId);
}

class DemoCustomerRepository implements CustomerRepository {
  @override
  Future<User?> getCurrentUser() async {
    return DemoUsersFixture.demoCustomerUser;
  }

  @override
  Future<CustomerProfile?> getCustomerProfile(String userId) async {
    return DemoUsersFixture.demoCustomerProfile;
  }
}
