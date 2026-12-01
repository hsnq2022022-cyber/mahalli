import 'package:flutter/material.dart';
import '../../features/onboarding/screens/onboarding_screen.dart';
import '../../features/customer/home/screens/customer_main_nav_screen.dart';
import '../../features/customer/discover/screens/discover_screen.dart';
import '../../features/customer/business_details/screens/business_details_screen.dart';
import '../../features/customer/loyalty/screens/my_cards_screen.dart';
import '../../features/customer/loyalty/screens/card_details_screen.dart';
import '../../features/customer/rewards/screens/rewards_screen.dart';
import '../../features/customer/activity/screens/activity_history_screen.dart';
import '../../features/customer/profile/screens/profile_screen.dart';
import '../../features/merchant/placeholder/screens/merchant_placeholder_screen.dart';

class AppRouter {
  static const String onboarding = '/';
  static const String customerHome = '/customer/home';
  static const String customerDiscover = '/customer/discover';
  static const String businessDetails = '/customer/business_details';
  static const String customerCards = '/customer/cards';
  static const String cardDetails = '/customer/card_details';
  static const String customerRewards = '/customer/rewards';
  static const String customerActivity = '/customer/activity';
  static const String customerProfile = '/customer/profile';
  static const String merchantShell = '/merchant/shell';

  static Route<dynamic> generateRoute(RouteSettings settings) {
    switch (settings.name) {
      case onboarding:
        return MaterialPageRoute(
          builder: (_) => const OnboardingScreen(),
          settings: settings,
        );

      case customerHome:
        final initialIndex = settings.arguments as int? ?? 0;
        return MaterialPageRoute(
          builder: (_) => CustomerMainNavScreen(initialIndex: initialIndex),
          settings: settings,
        );

      case customerDiscover:
        return MaterialPageRoute(
          builder: (_) => const DiscoverScreen(),
          settings: settings,
        );

      case businessDetails:
        final businessId = settings.arguments as String? ?? 'biz_milano_01';
        return MaterialPageRoute(
          builder: (_) => BusinessDetailsScreen(businessId: businessId),
          settings: settings,
        );

      case customerCards:
        return MaterialPageRoute(
          builder: (_) => const MyCardsScreen(),
          settings: settings,
        );

      case cardDetails:
        final cardId = settings.arguments as String? ?? 'card_milano_01';
        return MaterialPageRoute(
          builder: (_) => CardDetailsScreen(cardId: cardId),
          settings: settings,
        );

      case customerRewards:
        return MaterialPageRoute(
          builder: (_) => const RewardsScreen(),
          settings: settings,
        );

      case customerActivity:
        return MaterialPageRoute(
          builder: (_) => const ActivityHistoryScreen(),
          settings: settings,
        );

      case customerProfile:
        return MaterialPageRoute(
          builder: (_) => const ProfileScreen(),
          settings: settings,
        );

      case merchantShell:
        return MaterialPageRoute(
          builder: (_) => const MerchantPlaceholderScreen(),
          settings: settings,
        );

      default:
        return MaterialPageRoute(
          builder: (_) => const OnboardingScreen(),
          settings: settings,
        );
    }
  }
}
