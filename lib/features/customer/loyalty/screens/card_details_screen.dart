import 'package:flutter/material.dart';
import '../../../../core/localization/app_localizations.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/demo_mode_banner.dart';
import '../../../../models/loyalty_card.dart';
import '../../../../models/stamp_transaction.dart';
import '../../../../repositories/loyalty_repository.dart';
import '../widgets/interactive_stamp_card.dart';

class CardDetailsScreen extends StatefulWidget {
  final String cardId;

  const CardDetailsScreen({
    super.key,
    required this.cardId,
  });

  @override
  State<CardDetailsScreen> createState() => _CardDetailsScreenState();
}

class _CardDetailsScreenState extends State<CardDetailsScreen> {
  final LoyaltyRepository _loyaltyRepo = DemoLoyaltyRepository();

  LoyaltyCard? _card;
  List<StampTransaction> _transactions = [];
  bool _isLoading = true;

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    final c = await _loyaltyRepo.getCardById(widget.cardId);
    final txs = await _loyaltyRepo.getCardTransactions(widget.cardId);

    if (mounted) {
      setState(() {
        _card = c;
        _transactions = txs;
        _isLoading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final isArabic = context.isRtl;

    if (_isLoading) {
      return const Scaffold(
        body: Center(child: CircularProgressIndicator()),
      );
    }

    if (_card == null) {
      return Scaffold(
        appBar: AppBar(),
        body: Center(child: Text(context.tr('error_generic'))),
      );
    }

    final card = _card!;

    return Scaffold(
      appBar: AppBar(
        title: Text(card.business.localizedName(isArabic)),
        actions: const [
          DemoModeBanner(compact: true),
          SizedBox(width: 12),
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Hero Interactive Stamp Card
            InteractiveStampCard(card: card),

            const SizedBox(height: 24),

            // Stamp History Section Header
            Text(
              context.tr('nav_activity'),
              style: const TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.bold,
              ),
            ),
            const SizedBox(height: 12),

            if (_transactions.isEmpty)
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppColors.outlineLight),
                ),
                child: Text(
                  context.tr('activity_empty_subtitle'),
                  style: const TextStyle(color: AppColors.textSecondaryLight),
                ),
              )
            else
              ListView.separated(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                itemCount: _transactions.length,
                separatorBuilder: (_, __) => const Divider(height: 12),
                itemBuilder: (context, index) {
                  final tx = _transactions[index];
                  final stampNumber = _transactions.length - index;

                  return ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: CircleAvatar(
                      backgroundColor: AppColors.milanoGoldLight,
                      child: Text(
                        '#$stampNumber',
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.bold,
                          color: AppColors.milanoBrownDark,
                        ),
                      ),
                    ),
                    title: Text(
                      tx.note,
                      style: const TextStyle(fontWeight: FontWeight.w600),
                    ),
                    subtitle: Text(
                      '${tx.timestamp.day}/${tx.timestamp.month}/${tx.timestamp.year} • ${tx.timestamp.hour}:${tx.timestamp.minute.toString().padLeft(2, '0')}',
                      style: const TextStyle(fontSize: 12),
                    ),
                    trailing: Text(
                      '+${tx.stampsAdded} ${context.tr('stat_stamps')}',
                      style: const TextStyle(
                        fontWeight: FontWeight.bold,
                        color: AppColors.primary,
                      ),
                    ),
                  );
                },
              ),
          ],
        ),
      ),
    );
  }
}
