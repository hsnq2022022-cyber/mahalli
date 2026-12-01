import 'package:flutter/material.dart';
import '../../../../core/localization/app_localizations.dart';
import '../../../../core/routing/app_router.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../models/business.dart';
import '../../../../repositories/business_repository.dart';

class DiscoverScreen extends StatefulWidget {
  const DiscoverScreen({super.key});

  @override
  State<DiscoverScreen> createState() => _DiscoverScreenState();
}

class _DiscoverScreenState extends State<DiscoverScreen> {
  final BusinessRepository _businessRepo = DemoBusinessRepository();
  final TextEditingController _searchController = TextEditingController();

  List<Business> _businesses = [];
  String _selectedCategoryKey = 'filter_all';
  bool _isLoading = true;

  final List<String> _categoryFilterKeys = [
    'filter_all',
    'filter_cafes',
    'filter_restaurants',
    'filter_bakeries',
    'filter_retail',
  ];

  @override
  void initState() {
    super.initState();
    _fetchBusinesses();
  }

  Future<void> _fetchBusinesses() async {
    final businesses = await _businessRepo.getBusinesses(
      query: _searchController.text,
      category: _getCategoryQueryString(),
    );

    if (mounted) {
      setState(() {
        _businesses = businesses;
        _isLoading = false;
      });
    }
  }

  String? _getCategoryQueryString() {
    switch (_selectedCategoryKey) {
      case 'filter_cafes':
        return 'Cafes & Coffee';
      case 'filter_restaurants':
        return 'Restaurants';
      case 'filter_bakeries':
        return 'Bakeries & Desserts';
      case 'filter_retail':
        return 'Retail & Services';
      case 'filter_all':
      default:
        return null;
    }
  }

  @override
  Widget build(BuildContext context) {
    final isArabic = context.isRtl;

    return Scaffold(
      body: SafeArea(
        child: Column(
          children: [
            // Search Input Header
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
              child: TextField(
                controller: _searchController,
                onChanged: (_) => _fetchBusinesses(),
                decoration: InputDecoration(
                  hintText: context.tr('discover_search_hint'),
                  prefixIcon: const Icon(Icons.search_rounded),
                  suffixIcon: _searchController.text.isNotEmpty
                      ? IconButton(
                          icon: const Icon(Icons.clear_rounded),
                          onPressed: () {
                            _searchController.clear();
                            _fetchBusinesses();
                          },
                        )
                      : null,
                ),
              ),
            ),

            // Category Filter Chips
            SizedBox(
              height: 48,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 16),
                itemCount: _categoryFilterKeys.length,
                separatorBuilder: (_, __) => const SizedBox(width: 8),
                itemBuilder: (context, index) {
                  final key = _categoryFilterKeys[index];
                  final isSelected = key == _selectedCategoryKey;

                  return ChoiceChip(
                    label: Text(context.tr(key)),
                    selected: isSelected,
                    onSelected: (selected) {
                      if (selected) {
                        setState(() {
                          _selectedCategoryKey = key;
                        });
                        _fetchBusinesses();
                      }
                    },
                  );
                },
              ),
            ),

            const SizedBox(height: 8),

            // Results List
            Expanded(
              child: _isLoading
                  ? const Center(child: CircularProgressIndicator())
                  : _businesses.isEmpty
                      ? Center(
                          child: Text(
                            context.tr('cards_empty_subtitle'),
                            textAlign: TextAlign.center,
                            style: const TextStyle(
                              color: AppColors.textSecondaryLight,
                            ),
                          ),
                        )
                      : ListView.separated(
                          padding: const EdgeInsets.all(16),
                          itemCount: _businesses.length,
                          separatorBuilder: (_, __) => const SizedBox(height: 12),
                          itemBuilder: (context, index) {
                            final b = _businesses[index];
                            return _buildBusinessItem(context, b, isArabic);
                          },
                        ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildBusinessItem(BuildContext context, Business b, bool isArabic) {
    return Card(
      elevation: 1,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: AppColors.outlineLight),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: () {
          Navigator.of(context).pushNamed(
            AppRouter.businessDetails,
            arguments: b.id,
          );
        },
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 56,
                    height: 56,
                    decoration: BoxDecoration(
                      color: AppColors.primaryContainer.withOpacity(0.5),
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: Center(
                      child: Text(
                        b.logoEmoji,
                        style: const TextStyle(fontSize: 28),
                      ),
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          b.localizedName(isArabic),
                          style: const TextStyle(
                            fontSize: 17,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          b.localizedCategory(isArabic),
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.textSecondaryLight,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Row(
                          children: [
                            const Icon(
                              Icons.star_rounded,
                              size: 16,
                              color: Colors.amber,
                            ),
                            const SizedBox(width: 4),
                            Text(
                              '${b.rating}',
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                            Text(
                              ' (${b.reviewCount})',
                              style: const TextStyle(
                                fontSize: 12,
                                color: AppColors.textSecondaryLight,
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Text(
                b.localizedDescription(isArabic),
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 13,
                  color: AppColors.textSecondaryLight,
                ),
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  const Icon(
                    Icons.location_on_outlined,
                    size: 14,
                    color: AppColors.primary,
                  ),
                  const SizedBox(width: 4),
                  Expanded(
                    child: Text(
                      '${b.branches.length} ${isArabic ? "فروع متاحة" : "locations"} • ${b.branches.first.localizedAddress(isArabic)}',
                      style: const TextStyle(
                        fontSize: 11,
                        color: AppColors.primary,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
