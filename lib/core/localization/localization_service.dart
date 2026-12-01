import 'package:flutter/material.dart';

class LocalizationService {
  static final LocalizationService _instance = LocalizationService._internal();
  factory LocalizationService() => _instance;
  LocalizationService._internal();

  final ValueNotifier<Locale> currentLocale = ValueNotifier<Locale>(
    const Locale('en'),
  );

  bool get isArabic => currentLocale.value.languageCode == 'ar';

  void setLocale(Locale locale) {
    if (locale.languageCode == 'ar' || locale.languageCode == 'en') {
      currentLocale.value = locale;
    }
  }

  void toggleLanguage() {
    if (isArabic) {
      currentLocale.value = const Locale('en');
    } else {
      currentLocale.value = const Locale('ar');
    }
  }
}
