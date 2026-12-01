import 'package:flutter/material.dart';
import '../../../../core/localization/app_localizations.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../models/loyalty_card.dart';

class LoyaltyProgressBar extends StatelessWidget {
  final LoyaltyCard card;
  final bool isDarkBackground;

  const LoyaltyProgressBar({
    super.key,
    required this.card,
    this.isDarkBackground = true,
  });

  @override
  Widget build(BuildContext context) {
    final textColor = isDarkBackground ? Colors.white : AppColors.textPrimaryLight;
    final subtextColor = isDarkBackground
        ? Colors.white.withOpacity(0.75)
        : AppColors.textSecondaryLight;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              context.tr('stamps_progress', args: {
                'earned': card.earnedStamps,
                'required': card.requiredStamps,
              }),
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.bold,
                color: textColor,
              ),
            ),
            Text(
              '${(card.progressRatio * 100).toInt()}%',
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.bold,
                color: isDarkBackground ? AppColors.milanoGold : AppColors.primary,
              ),
            ),
          ],
        ),
        const SizedBox(height: 6),
        ClipRRect(
          borderRadius: BorderRadius.circular(8),
          child: LinearProgressIndicator(
            value: card.progressRatio,
            minHeight: 10,
            backgroundColor: isDarkBackground
                ? Colors.white.withOpacity(0.2)
                : AppColors.outlineLight.withOpacity(0.5),
            valueColor: AlwaysStoppedAnimation<Color>(
              card.isRewardEligible
                  ? AppColors.success
                  : (isDarkBackground ? AppColors.milanoGold : AppColors.primary),
            ),
          ),
        ),
        const SizedBox(height: 6),
        Text(
          card.isRewardEligible
              ? context.tr('reward_ready')
              : context.tr('stamps_remaining', args: {
                  'count': card.remainingStamps,
                }),
          style: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w500,
            color: card.isRewardEligible ? AppColors.success : subtextColor,
          ),
        ),
      ],
    );
  }
}
