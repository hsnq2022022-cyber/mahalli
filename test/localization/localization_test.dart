import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mahalli/core/localization/app_localizations.dart';
import 'package:mahalli/core/localization/localization_service.dart';

void main() {
  group('Localization Service & Translation Tests', () {
    final Map<String, String> enStrings = {
      'app_name': 'MAHALLI',
      'demo_mode': 'Demo Mode',
      'stamps_progress': '{earned} of {required} stamps',
      'stamps_remaining': '{count} more stamps to reward',
      'nav_home': 'Home',
      'nav_discover': 'Discover',
    };

    final Map<String, String> arStrings = {
      'app_name': 'محلي',
      'demo_mode': 'الوضع التجريبي',
      'stamps_progress': '{earned} من {required} أختام',
      'stamps_remaining': 'متبقي {count} أختام للحصول على المكافأة',
      'nav_home': 'الرئيسية',
      'nav_discover': 'استكشف',
    };

    test('Default English translation and LTR directionality', () {
      final locEn = AppLocalizations(const Locale('en'), enStrings);

      expect(locEn.isRtl, isFalse);
      expect(locEn.translate('app_name'), equals('MAHALLI'));
      expect(locEn.translate('demo_mode'), equals('Demo Mode'));
      expect(
        locEn.translate('stamps_progress', args: {'earned': 6, 'required': 8}),
        equals('6 of 8 stamps'),
      );
      expect(
        locEn.translate('stamps_remaining', args: {'count': 2}),
        equals('2 more stamps to reward'),
      );
    });

    test('Arabic switch and RTL directionality', () {
      final locAr = AppLocalizations(const Locale('ar'), arStrings);

      expect(locAr.isRtl, isTrue);
      expect(locAr.translate('app_name'), equals('محلي'));
      expect(locAr.translate('demo_mode'), equals('الوضع التجريبي'));
      expect(
        locAr.translate('stamps_progress', args: {'earned': 6, 'required': 8}),
        equals('6 من 8 أختام'),
      );
      expect(
        locAr.translate('stamps_remaining', args: {'count': 2}),
        equals('متبقي 2 أختام للحصول على المكافأة'),
      );
    });

    test('LocalizationService reactive language toggle', () {
      final service = LocalizationService();
      service.setLocale(const Locale('en'));
      expect(service.isArabic, isFalse);
      expect(service.currentLocale.value.languageCode, equals('en'));

      service.toggleLanguage();
      expect(service.isArabic, isTrue);
      expect(service.currentLocale.value.languageCode, equals('ar'));

      service.toggleLanguage();
      expect(service.isArabic, isFalse);
      expect(service.currentLocale.value.languageCode, equals('en'));
    });
  });
}
