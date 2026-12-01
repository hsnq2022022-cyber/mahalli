import 'package:flutter/material.dart';
import '../../../../core/localization/app_localizations.dart';
import '../../../../core/theme/app_colors.dart';

class StampSlotWidget extends StatelessWidget {
  final int index;
  final bool isEarned;
  final String iconName;
  final VoidCallback? onTap;

  const StampSlotWidget({
    super.key,
    required this.index,
    required this.isEarned,
    this.iconName = 'coffee',
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final tooltipMessage = isEarned
        ? context.tr('slot_earned_tooltip')
        : context.tr('slot_empty_tooltip');

    return Tooltip(
      message: tooltipMessage,
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          onTap: onTap ?? () => _showSlotDetails(context),
          borderRadius: BorderRadius.circular(16),
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 250),
            padding: const EdgeInsets.all(6),
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: isEarned
                  ? AppColors.milanoGold.withOpacity(0.9)
                  : Colors.white.withOpacity(0.12),
              border: Border.all(
                color: isEarned
                    ? AppColors.milanoGoldLight
                    : Colors.white.withOpacity(0.35),
                width: isEarned ? 2.0 : 1.5,
              ),
              boxShadow: isEarned
                  ? [
                      BoxShadow(
                        color: AppColors.milanoGold.withOpacity(0.4),
                        blurRadius: 8,
                        offset: const Offset(0, 2),
                      ),
                    ]
                  : null,
            ),
            child: Center(
              child: isEarned
                  ? Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(
                          _getIconData(iconName),
                          size: 20,
                          color: AppColors.milanoBrownDark,
                        ),
                        const SizedBox(height: 2),
                        Text(
                          '$index',
                          style: const TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.bold,
                            color: AppColors.milanoBrownDark,
                          ),
                        ),
                      ],
                    )
                  : Text(
                      '$index',
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                        color: Colors.white.withOpacity(0.45),
                      ),
                    ),
            ),
          ),
        ),
      ),
    );
  }

  IconData _getIconData(String name) {
    switch (name) {
      case 'bakery':
        return Icons.bakery_dining_rounded;
      case 'grill':
        return Icons.restaurant_rounded;
      case 'coffee':
      default:
        return Icons.coffee_rounded;
    }
  }

  void _showSlotDetails(BuildContext context) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Row(
          children: [
            Icon(
              isEarned ? Icons.check_circle_rounded : Icons.radio_button_unchecked,
              color: isEarned ? AppColors.success : AppColors.secondary,
            ),
            const SizedBox(width: 8),
            Text('${ctx.tr('stat_stamps')} #$index'),
          ],
        ),
        content: Text(
          isEarned
              ? ctx.tr('slot_earned_tooltip')
              : ctx.tr('slot_empty_tooltip'),
        ),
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
