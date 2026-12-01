import 'package:flutter/material.dart';
import '../localization/app_localizations.dart';
import '../theme/app_colors.dart';

class DemoModeBanner extends StatelessWidget {
  final bool compact;
  final VoidCallback? onTap;

  const DemoModeBanner({
    super.key,
    this.compact = false,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    if (compact) {
      return GestureDetector(
        onTap: onTap ?? () => _showDemoDialog(context),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
          decoration: BoxDecoration(
            color: AppColors.demoTagBackground,
            borderRadius: BorderRadius.circular(8),
            border: Border.all(color: AppColors.demoTagText.withOpacity(0.3)),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(
                Icons.science_outlined,
                size: 14,
                color: AppColors.demoTagText,
              ),
              const SizedBox(width: 4),
              Text(
                context.tr('demo_mode'),
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.bold,
                  color: AppColors.demoTagText,
                ),
              ),
            ],
          ),
        ),
      );
    }

    return Container(
      width: double.infinity,
      color: AppColors.demoTagBackground,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      child: Row(
        children: [
          const Icon(
            Icons.info_outline,
            size: 18,
            color: AppColors.demoTagText,
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              context.tr('demo_mode_desc'),
              style: const TextStyle(
                fontSize: 12,
                color: AppColors.demoTagText,
                fontWeight: FontWeight.w500,
              ),
            ),
          ),
        ],
      ),
    );
  }

  static void _showDemoDialog(BuildContext context) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Row(
          children: [
            const Icon(Icons.science_outlined, color: AppColors.secondary),
            const SizedBox(width: 8),
            Text(ctx.tr('demo_notice')),
          ],
        ),
        content: Text(ctx.tr('demo_mode_desc')),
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
