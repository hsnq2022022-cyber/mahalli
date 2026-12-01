import 'package:flutter/material.dart';
import '../../../core/localization/app_localizations.dart';
import '../../../models/loyalty_card.dart';

enum WalletPlatform {
  appleWallet,
  googleWallet,
}

class WalletPassResult {
  final bool isSupported;
  final bool isSimulated;
  final String message;

  const WalletPassResult({
    required this.isSupported,
    required this.isSimulated,
    required this.message,
  });
}

abstract class WalletPassService {
  Future<bool> isWalletAvailable(WalletPlatform platform);
  Future<WalletPassResult> requestAddToWallet(
    BuildContext context,
    LoyaltyCard card,
    WalletPlatform platform,
  );
}

class DemoWalletPassService implements WalletPassService {
  @override
  Future<bool> isWalletAvailable(WalletPlatform platform) async {
    // In demo mode, platforms are surfaced for UI preview without claiming real OS entitlement.
    return true;
  }

  @override
  Future<WalletPassResult> requestAddToWallet(
    BuildContext context,
    LoyaltyCard card,
    WalletPlatform platform,
  ) async {
    // Explicitly does NOT claim real wallet success or fake Apple/Google wallet sync
    return WalletPassResult(
      isSupported: false,
      isSimulated: true,
      message: context.tr('wallet_dialog_body'),
    );
  }
}
