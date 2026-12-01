import 'package:flutter/material.dart';
import '../../../../core/localization/app_localizations.dart';
import '../../../../core/localization/localization_service.dart';
import '../../../../core/routing/app_router.dart';
import '../../../../core/widgets/demo_mode_banner.dart';
import '../../discover/screens/discover_screen.dart';
import '../../loyalty/screens/my_cards_screen.dart';
import '../../rewards/screens/rewards_screen.dart';
import '../../activity/screens/activity_history_screen.dart';
import 'home_screen.dart';

class CustomerMainNavScreen extends StatefulWidget {
  final int initialIndex;

  const CustomerMainNavScreen({
    super.key,
    this.initialIndex = 0,
  });

  @override
  State<CustomerMainNavScreen> createState() => _CustomerMainNavScreenState();
}

class _CustomerMainNavScreenState extends State<CustomerMainNavScreen> {
  late int _currentIndex;

  final List<Widget> _pages = const [
    HomeScreen(),
    DiscoverScreen(),
    MyCardsScreen(),
    RewardsScreen(),
    ActivityHistoryScreen(),
  ];

  @override
  void initState() {
    super.initState();
    _currentIndex = widget.initialIndex;
  }

  void _onTabSelected(int index) {
    setState(() {
      _currentIndex = index;
    });
  }

  @override
  Widget build(BuildContext context) {
    final locService = LocalizationService();
    final isArabic = context.isRtl;

    return Scaffold(
      appBar: AppBar(
        title: Row(
          children: [
            Text(
              context.tr('app_name'),
              style: const TextStyle(
                fontWeight: FontWeight.bold,
                letterSpacing: 1.1,
              ),
            ),
            const SizedBox(width: 8),
            const DemoModeBanner(compact: true),
          ],
        ),
        actions: [
          IconButton(
            tooltip: isArabic ? 'English' : 'العربية',
            icon: const Icon(Icons.language_rounded),
            onPressed: () => locService.toggleLanguage(),
          ),
          IconButton(
            tooltip: context.tr('nav_profile'),
            icon: const Icon(Icons.account_circle_outlined),
            onPressed: () {
              Navigator.of(context).pushNamed(AppRouter.customerProfile);
            },
          ),
          const SizedBox(width: 8),
        ],
      ),
      body: IndexedStack(
        index: _currentIndex,
        children: _pages,
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _currentIndex,
        onDestinationSelected: _onTabSelected,
        destinations: [
          NavigationDestination(
            icon: const Icon(Icons.home_outlined),
            selectedIcon: const Icon(Icons.home_rounded),
            label: context.tr('nav_home'),
          ),
          NavigationDestination(
            icon: const Icon(Icons.explore_outlined),
            selectedIcon: const Icon(Icons.explore_rounded),
            label: context.tr('nav_discover'),
          ),
          NavigationDestination(
            icon: const Icon(Icons.style_outlined),
            selectedIcon: const Icon(Icons.style_rounded),
            label: context.tr('nav_cards'),
          ),
          NavigationDestination(
            icon: const Icon(Icons.card_giftcard_outlined),
            selectedIcon: const Icon(Icons.card_giftcard_rounded),
            label: context.tr('nav_rewards'),
          ),
          NavigationDestination(
            icon: const Icon(Icons.history_outlined),
            selectedIcon: const Icon(Icons.history_rounded),
            label: context.tr('nav_activity'),
          ),
        ],
      ),
    );
  }
}
