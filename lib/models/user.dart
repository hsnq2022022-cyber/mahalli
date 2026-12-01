enum UserRole {
  customer,
  merchant,
}

class User {
  final String id;
  final String name;
  final String email;
  final String phone;
  final UserRole role;
  final DateTime createdAt;

  const User({
    required this.id,
    required this.name,
    required this.email,
    required this.phone,
    required this.role,
    required this.createdAt,
  });

  bool get isCustomer => role == UserRole.customer;
  bool get isMerchant => role == UserRole.merchant;
}
