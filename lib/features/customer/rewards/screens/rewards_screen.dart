import 'package:flutter/material.dart';
import '../../../../core/localization/app_localizations.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../models/reward.dart';
import '../../../../models/loyalty_card.dart';
import '../../../../models/business.dart';
import '../../../../models/loyalty_program.dart';
import '../../../../models/loyalty_card.dart';
import '../../../../models/business.dart';
import '../../../../models/loyalty_program.dart';
import '../../../../models/loyalty_card.dart';
import '../../../../repositories/loyalty_repository.dart';

class RewardsScreen extends StatefulWidget {
  const RewardsScreen({super.key});

  @override
  State<RewardsScreen> createState() => _RewardsScreenState();
}

class _RewardsScreenState extends State<RewardsScreen> {
  final LoyaltyRepository _loyaltyRepo = DemoLoyaltyRepository();

  List<Reward> _rewards = [];
  List<LoyaltyCard> _cards = [];
  bool _isLoading = true;

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    final rewards = await _loyaltyRepo.getAvailableRewards('user_cust_001');
    final cards = await _loyaltyRepo.getCustomerCards('user_cust_001');

    if (mounted) {
      setState(() {
        _rewards = rewards;
        _cards = cards;
        _isLoading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final isArabic = context.isRtl;

    return Scaffold(
      body: SafeArea(
        child: _isLoading
            ? const Center(child: CircularProgressIndicator())
            : _rewards.isEmpty
                ? Center(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          const Icon(
                            Icons.card_giftcard_rounded,
                            size: 64,
                            color: AppColors.textSecondaryLight,
                          ),
                          const SizedBox(height: 16),
                          Text(
                            context.tr('rewards_empty_title'),
                            style: const TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                          const SizedBox(height: 8),
                          Text(
                            context.tr('rewards_empty_subtitle'),
                            textAlign: TextAlign.center,
                            style: const TextStyle(
                              color: AppColors.textSecondaryLight,
                            ),
                          ),
                        ],
                      ),
                    ),
                  )
                : ListView.separated(
                    padding: const EdgeInsets.all(16),
                    itemCount: _rewards.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 16),
                    itemBuilder: (context, index) {
                      final rew = _rewards[index];
                      // Find customer progress for this reward's business
                      // Safely locate the loyalty card that matches this reward's business.
    LoyaltyCard? matchCard;
    for (final c in _cards) {
      if (c.business.id == rew.businessId) {
        matchCard = c;
        break;
      }
    }
    // Eligibility: only if a matching card exists and earned stamps meet reward's requirement.
    final isEligible = matchCard != null && matchCard.earnedStamps >= rew.requiredStamps;

    return _buildRewardCard(
      context,
      rew,
      matchCard, // nullable
      isEligible,
      isArabic,
    );
                  

                      return _buildRewardCard(
                        context,
                        rew,
                        matchCard,
                        isEligible,
                        isArabic,
                      );
                    },
                  ),
      ),
    );
  }

  Widget _buildRewardCard(
    BuildContext context,
    Reward rew,
    LoyaltyCard? card,
    bool isEligible,
    bool isArabic,
  ) {
    // Safe local values for nullable card
    final String businessName = card?.business.localizedName(isArabic) ?? '';
    final int earnedStamps = card?.earnedStamps ?? 0;

    return Card(
      elevation: 1,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(
          color: isEligible ? AppColors.success : AppColors.outlineLight,
          width: isEligible ? 2 : 1,
        ),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: isEligible
                        ? AppColors.primaryContainer
                        : AppColors.surfaceVariantLight,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Icon(
                    Icons.card_giftcard_rounded,
                    color: isEligible ? AppColors.primary : AppColors.textSecondaryLight,
                    size: 26,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        rew.localizedTitle(isArabic),
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      Text(
                        businessName,
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.textSecondaryLight,
                        ),
                      ),
                    ],
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: isEligible
                        ? AppColors.primaryContainer
                        : AppColors.surfaceVariantLight,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    isEligible
                        ? context.tr('reward_ready')
                        : context.tr('stamps_progress', args: {
                            'earned': earnedStamps,
                            'required': rew.requiredStamps,
                          }),
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.bold,
                      color: isEligible
                          ? AppColors.primary
                          : AppColors.textSecondaryLight,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Text(
              rew.localizedDescription(isArabic),
              style: const TextStyle(
                fontSize: 13,
                color: AppColors.textSecondaryLight,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              '${context.tr('rewards_expires', args: {'days': rew.expiryDays})} • ${rew.localizedTerms(isArabic)}',
              style: const TextStyle(
                fontSize: 11,
                color: AppColors.textSecondaryLight,
              ),
            ),
            const SizedBox(height: 16),
            ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: isEligible ? AppColors.primary : Colors.grey.shade400,
              ),
              onPressed: () {
                _handleClaimPress(context, rew, isEligible);
              },
              child: Text(
                isEligible
                    ? context.tr('rewards_claim')
                    : context.tr('stamps_remaining', args: {
                        'count': (rew.requiredStamps - earnedStamps).clamp(0, rew.requiredStamps),
                      }),
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _handleClaimPress(BuildContext context, Reward rew, bool isEligible) {
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Row(
          children: [
            Icon(
              isEligible ? Icons.card_giftcard_rounded : Icons.info_outline,
              color: isEligible ? AppColors.primary : AppColors.secondary,
            ),
            const SizedBox(width: 8),
            Text(ctx.tr('demo_notice')),
          ],
        ),
        content: Text(
          isEligible
              ? 'Demo Simulation: Reward "${rew.titleEn}" code #REW-7788 generated. Show to cashier upon checkout.'
              : ctx.tr('stamps_remaining', args: {'count': 2}),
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
