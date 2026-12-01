import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:mahalli/core/localization/app_localizations.dart';
import 'package:mahalli/core/theme/app_theme.dart';

Widget createTestableWidget({
  required Widget child,
  Locale locale = const Locale('en'),
  Map<String, String>? testStrings,
}) {
  final strings = testStrings ?? _defaultTestStrings(locale.languageCode);

  return MaterialApp(
    theme: AppTheme.lightTheme,
    locale: locale,
    supportedLocales: const [
      Locale('en'),
      Locale('ar'),
    ],
    localizationsDelegates: [
      _TestLocalizationsDelegate(locale, strings),
      GlobalMaterialLocalizations.delegate,
      GlobalWidgetsLocalizations.delegate,
      GlobalCupertinoLocalizations.delegate,
    ],
    home: child,
  );
}

class _TestLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  final Locale locale;
  final Map<String, String> strings;

  _TestLocalizationsDelegate(this.locale, this.strings);

  @override
  bool isSupported(Locale locale) => true;

  @override
  Future<AppLocalizations> load(Locale locale) async {
    return AppLocalizations(locale, strings);
  }

  @override
  bool shouldReload(covariant LocalizationsDelegate<AppLocalizations> old) =>
      false;
}

Map<String, String> _defaultTestStrings(String lang) {
  if (lang == 'ar') {
    return {
      'app_name': 'محلي',
      'demo_mode': 'الوضع التجريبي',
      'demo_mode_desc': 'معاينة محلية بدون خادم حقيقي.',
      'demo_notice': 'تنبيه تجريبي',
      'dialog_close': 'إغلاق',
      'stamps_progress': '{earned} من {required} أختام',
      'stamps_remaining': 'متبقي {count} أختام للحصول على المكافأة',
      'reward_ready': 'المكافأة جاهزة للاستلام!',
      'interactive_hint': 'المس أي خانة لمعرفة تفاصيل الختم',
      'wallet_add_button': 'إضافة إلى المحفظة',
      'wallet_dialog_title': 'واجهة المحفظة الرقمية',
      'wallet_dialog_body': 'في الوضع التجريبي، يتم تمثيل واجهات Apple Wallet كواجهة مجردة.',
      'slot_earned_tooltip': 'ختم مكتسب',
      'slot_empty_tooltip': 'خانة فارغة',
      'qr_scan_demo_title': 'رمز الختم التجريبي',
      'qr_scan_demo_desc': 'أظهر هذا الرمز للكاشير ليقوم بمسحه.',
      'qr_offline_code': 'معرف البطاقة: #MLN-8842-DEMO',
      'flip_to_card': 'انقر لعرض خانات الأختام',
      'home_greeting': 'أهلاً بك،',
      'profile_name': 'سامي المنصور',
      'profile_tier': 'مستكشف ذهبي',
      'profile_member_since': 'عضو منذ نوفمبر 2026',
      'profile_language': 'اللغة',
      'profile_theme': 'المظهر',
      'profile_theme_system': 'حسب النظام',
      'profile_security_notice': 'الأمان',
      'profile_security_desc': 'الخصوصية والأمان',
      'profile_switch_role': 'تبديل الدور',
      'merchant_shell_title': 'واجهة التاجر',
      'stat_cards': 'بطاقات نشطة',
      'stat_stamps': 'أختام مكتسبة',
      'stat_rewards': 'مكافآت متاحة',
      'home_active_cards': 'بطاقات الأختام النشطة',
      'home_featured_places': 'أماكن مميزة',
      'home_recent_activity': 'آخر النشاطات',
      'view_all': 'عرض الكل',
      'business_reviews': 'تقييم',
      'cards_title': 'بطاقات الولاء',
      'cards_empty_title': 'لا توجد بطاقات أختام',
      'cards_empty_subtitle': 'استكشف المتاجر المحلية',
      'discover_search_hint': 'ابحث عن مقاهي...',
      'filter_all': 'الكل',
      'filter_cafes': 'مقاهي وقهوة',
      'filter_restaurants': 'مطاعم',
      'filter_bakeries': 'مخابز وحلويات',
      'filter_retail': 'متاجر وخدمات',
      'business_details_title': 'تفاصيل المتجر',
      'business_about': 'عن هذا المكان',
      'business_branches': 'الفروع والمواقع',
      'business_program': 'برنامج الولاء',
      'business_already_member': 'أنت مشترك بالفعل',
      'business_join_program': 'الانضمام للبرنامج',
      'nav_home': 'الرئيسية',
      'nav_discover': 'استكشف',
      'nav_cards': 'بطاقاتي',
      'nav_rewards': 'المكافآت',
      'nav_activity': 'النشاط',
      'nav_profile': 'الملف الشخصي',
      'rewards_title': 'المكافآت',
      'rewards_empty_title': 'لا توجد مكافآت',
      'rewards_empty_subtitle': 'اجمع المزيد من الأختام',
      'rewards_claim': 'استلام المكافأة',
      'rewards_expires': 'صالح لمدة {days} يوم',
      'activity_title': 'سجل النشاطات',
      'activity_empty_title': 'لا يوجد نشاط',
      'activity_empty_subtitle': 'ستظهر هنا النشاطات',
      'activity_stamp_earned': 'ختم مكتسب',
      'activity_reward_redeemed': 'مكافأة مستردة',
      'activity_card_joined': 'تفعيل بطاقة',
    };
  }

  return {
    'app_name': 'MAHALLI',
    'demo_mode': 'Demo Mode',
    'demo_mode_desc': 'Offline preview with mock data.',
    'demo_notice': 'Notice',
    'dialog_close': 'Close',
    'stamps_progress': '{earned} of {required} stamps',
    'stamps_remaining': '{count} more stamps to reward',
    'reward_ready': 'Reward Ready to Claim!',
    'interactive_hint': 'Tap any slot to inspect stamp information',
    'wallet_add_button': 'Add to Digital Wallet',
    'wallet_dialog_title': 'Digital Wallet Interface',
    'wallet_dialog_body': 'In demo mode, native Apple Wallet is simulated.',
    'slot_earned_tooltip': 'Stamp collected on qualifying visit',
    'slot_empty_tooltip': 'Empty slot',
    'qr_scan_demo_title': 'Demo Stamp QR',
    'qr_scan_demo_desc': 'Show this QR code to the cashier.',
    'qr_offline_code': 'Card ID: #MLN-8842-DEMO',
    'flip_to_card': 'Tap to view stamp slots',
    'home_greeting': 'Welcome back,',
    'profile_name': 'Sami Al-Mansoor',
    'profile_tier': 'Gold Local Explorer',
    'profile_member_since': 'Member since Nov 2026',
    'profile_language': 'Language',
    'profile_theme': 'App Theme',
    'profile_theme_system': 'System Default',
    'profile_security_notice': 'Security Note',
    'profile_security_desc': 'Strict privacy demo mode.',
    'profile_switch_role': 'Switch Role',
    'merchant_shell_title': 'Merchant Shell',
    'stat_cards': 'Active Cards',
    'stat_stamps': 'Stamps Earned',
    'stat_rewards': 'Rewards Ready',
    'home_active_cards': 'Active Stamp Cards',
    'home_featured_places': 'Featured Local Spots',
    'home_recent_activity': 'Recent Activity',
    'view_all': 'View All',
    'business_reviews': 'reviews',
    'cards_title': 'My Loyalty Cards',
    'cards_empty_title': 'No Stamp Cards Yet',
    'cards_empty_subtitle': 'Explore local businesses',
    'discover_search_hint': 'Search coffees, restaurants...',
    'filter_all': 'All',
    'filter_cafes': 'Cafes & Coffee',
    'filter_restaurants': 'Restaurants',
    'filter_bakeries': 'Bakeries & Desserts',
    'filter_retail': 'Retail & Services',
    'business_details_title': 'Business Details',
    'business_about': 'About This Place',
    'business_branches': 'Branches & Locations',
    'business_program': 'Loyalty Program',
    'business_already_member': 'You Are a Member',
    'business_join_program': 'Join Loyalty Program',
    'nav_home': 'Home',
    'nav_discover': 'Discover',
    'nav_cards': 'My Cards',
    'nav_rewards': 'Rewards',
    'nav_activity': 'Activity',
    'nav_profile': 'Profile',
    'rewards_title': 'Available Rewards',
    'rewards_empty_title': 'No Rewards Yet',
    'rewards_empty_subtitle': 'Collect more stamps',
    'rewards_claim': 'Claim Reward',
    'rewards_expires': 'Valid for {days} days',
    'activity_title': 'Activity History',
    'activity_empty_title': 'No Activity Recorded',
    'activity_empty_subtitle': 'Your collections will appear here',
    'activity_stamp_earned': 'Stamp Earned',
    'activity_reward_redeemed': 'Reward Redeemed',
    'activity_card_joined': 'Card Activated',
  };
}
