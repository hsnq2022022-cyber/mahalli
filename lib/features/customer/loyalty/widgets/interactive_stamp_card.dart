import 'package:flutter/material.dart';
import '../../../../core/constants/app_constants.dart';
import '../../../../core/localization/app_localizations.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../models/loyalty_card.dart';
import '../../../wallet/interfaces/wallet_pass_service.dart';
import 'loyalty_progress_bar.dart';
import 'stamp_slot_widget.dart';

class InteractiveStampCard extends StatefulWidget {
  final LoyaltyCard card;
  final bool isInteractive;
  final VoidCallback? onCardTapped;

  const InteractiveStampCard({
    super.key,
    required this.card,
    this.isInteractive = true,
    this.onCardTapped,
  });

  @override
  State<InteractiveStampCard> createState() => _InteractiveStampCardState();
}

class _InteractiveStampCardState extends State<InteractiveStampCard> {
  bool _showQrBack = false;
  final WalletPassService _walletService = DemoWalletPassService();

  @override
  Widget build(BuildContext context) {
    final isArabic = context.isRtl;
    final card = widget.card;

    return AnimatedSwitcher(
      duration: const Duration(milliseconds: 350),
      transitionBuilder: (widget, animation) {
        return ScaleTransition(scale: animation, child: widget);
      },
      child: _showQrBack ? _buildQrSide(context) : _buildStampSide(context, isArabic, card),
    );
  }

  Widget _buildStampSide(BuildContext context, bool isArabic, LoyaltyCard card) {
    final isMilano = card.business.id == AppConstants.milanoBusinessId;

    return Container(
      key: const ValueKey('stamp_front_side'),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(24),
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: isMilano
              ? [
                  AppColors.milanoBrownDark,
                  AppColors.milanoBrownMedium,
                  const Color(0xFF1E1008),
                ]
              : [
                  AppColors.primary,
                  const Color(0xFF163E32),
                  const Color(0xFF09241C),
                ],
        ),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(0.25),
            blurRadius: 18,
            offset: const Offset(0, 8),
          ),
        ],
      ),
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          // Header: Logo, Name, Category, Demo Tag
          Row(
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(
                  color: Colors.white.withOpacity(0.15),
                  shape: BoxShape.circle,
                  border: Border.all(
                    color: AppColors.milanoGold.withOpacity(0.5),
                    width: 1.5,
                  ),
                ),
                child: Center(
                  child: Text(
                    card.business.logoEmoji,
                    style: const TextStyle(fontSize: 24),
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      card.business.localizedName(isArabic),
                      style: const TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.bold,
                        color: Colors.white,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      card.program.localizedTitle(isArabic),
                      style: TextStyle(
                        fontSize: 12,
                        color: AppColors.milanoGoldLight.withOpacity(0.9),
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                  ],
                ),
              ),
              GestureDetector(
                onTap: () {
                  setState(() {
                    _showQrBack = !_showQrBack;
                  });
                },
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  decoration: BoxDecoration(
                    color: Colors.white.withOpacity(0.15),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(
                        Icons.qr_code_2_rounded,
                        color: Colors.white,
                        size: 16,
                      ),
                      const SizedBox(width: 4),
                      Text(
                        isArabic ? 'الرمز' : 'QR',
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 11,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),

          const SizedBox(height: 18),

          // Dynamic Stamp Slots Grid (Never hardcoded to 8)
          LayoutBuilder(
            builder: (context, constraints) {
              // Calculate column count dynamically
              final totalSlots = card.requiredStamps;
              final columns = totalSlots <= 6 ? 3 : 4;

              return GridView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                itemCount: totalSlots,
                gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: columns,
                  mainAxisSpacing: 12,
                  crossAxisSpacing: 12,
                  childAspectRatio: 1.0,
                ),
                itemBuilder: (context, index) {
                  final slotNumber = index + 1;
                  final isEarned = slotNumber <= card.earnedStamps;

                  return StampSlotWidget(
                    index: slotNumber,
                    isEarned: isEarned,
                    iconName: card.program.stampIconName,
                  );
                },
              );
            },
          ),

          const SizedBox(height: 18),

          // Progress Bar
          LoyaltyProgressBar(card: card, isDarkBackground: true),

          const SizedBox(height: 14),

          // Footer action row: Wallet simulation & Hint
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Expanded(
                child: Text(
                  context.tr('interactive_hint'),
                  style: TextStyle(
                    fontSize: 11,
                    color: Colors.white.withOpacity(0.6),
                  ),
                ),
              ),
              TextButton.icon(
                onPressed: () => _handleWalletPress(context, card),
                style: TextButton.styleFrom(
                  foregroundColor: AppColors.milanoGold,
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                ),
                icon: const Icon(Icons.wallet_rounded, size: 16),
                label: Text(
                  context.tr('wallet_add_button'),
                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildQrSide(BuildContext context) {
    final isArabic = context.isRtl;
    final card = widget.card;

    return Container(
      key: const ValueKey('qr_back_side'),
      width: double.infinity,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(24),
        color: Colors.white,
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(0.15),
            blurRadius: 18,
            offset: const Offset(0, 8),
          ),
        ],
        border: Border.all(color: AppColors.outlineLight),
      ),
      padding: const EdgeInsets.all(20),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                card.business.localizedName(isArabic),
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.bold,
                  color: AppColors.textPrimaryLight,
                ),
              ),
              IconButton(
                icon: const Icon(Icons.close_rounded),
                onPressed: () {
                  setState(() {
                    _showQrBack = false;
                  });
                },
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            context.tr('qr_scan_demo_title'),
            style: const TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w700,
              color: AppColors.primary,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            context.tr('qr_scan_demo_desc'),
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 12,
              color: AppColors.textSecondaryLight,
            ),
          ),
          const SizedBox(height: 16),
          // Clean custom-rendered offline QR preview box
          Container(
            width: 160,
            height: 160,
            decoration: BoxDecoration(
              color: Colors.black,
              borderRadius: BorderRadius.circular(16),
            ),
            child: Stack(
              alignment: Alignment.center,
              children: [
                // Simulated QR pattern grid
                Padding(
                  padding: const EdgeInsets.all(12),
                  child: GridView.builder(
                    physics: const NeverScrollableScrollPhysics(),
                    gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: 6,
                      crossAxisSpacing: 6,
                      mainAxisSpacing: 6,
                    ),
                    itemCount: 36,
                    itemBuilder: (context, idx) {
                      final isWhite = (idx % 2 == 0) || (idx % 7 == 0);
                      return Container(
                        decoration: BoxDecoration(
                          color: isWhite ? Colors.white : Colors.black,
                          borderRadius: BorderRadius.circular(2),
                        ),
                      );
                    },
                  ),
                ),
                Container(
                  padding: const EdgeInsets.all(8),
                  decoration: const BoxDecoration(
                    color: Colors.white,
                    shape: BoxShape.circle,
                  ),
                  child: Text(
                    card.business.logoEmoji,
                    style: const TextStyle(fontSize: 20),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          Text(
            context.tr('qr_offline_code'),
            style: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.bold,
              letterSpacing: 1.1,
              color: AppColors.textPrimaryLight,
            ),
          ),
          const SizedBox(height: 12),
          OutlinedButton(
            onPressed: () {
              setState(() {
                _showQrBack = false;
              });
            },
            child: Text(context.tr('flip_to_card')),
          ),
        ],
      ),
    );
  }

  void _handleWalletPress(BuildContext context, LoyaltyCard card) async {
    final result = await _walletService.requestAddToWallet(
      context,
      card,
      WalletPlatform.appleWallet,
    );

    if (!context.mounted) return;

    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Row(
          children: [
            const Icon(Icons.wallet_rounded, color: AppColors.secondary),
            const SizedBox(width: 8),
            Text(ctx.tr('wallet_dialog_title')),
          ],
        ),
        content: Text(result.message),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: Text(ctx.tr('dialog_close')),
          ),
        ],
      ),
    );
  }
}
