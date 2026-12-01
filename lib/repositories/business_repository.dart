import '../models/business.dart';
import '../models/loyalty_program.dart';
import 'fixtures/demo_businesses.dart';

abstract class BusinessRepository {
  Future<List<Business>> getBusinesses({String? query, String? category});
  Future<Business?> getBusinessById(String id);
  Future<LoyaltyProgram?> getProgramForBusiness(String businessId);
}

class DemoBusinessRepository implements BusinessRepository {
  @override
  Future<List<Business>> getBusinesses({String? query, String? category}) async {
    List<Business> list = DemoBusinessesFixture.allBusinesses;

    if (category != null && category.isNotEmpty && category != 'All' && category != 'الكل') {
      list = list.where((b) {
        return b.categoryEn.toLowerCase() == category.toLowerCase() ||
            b.categoryAr == category;
      }).toList();
    }

    if (query != null && query.trim().isNotEmpty) {
      final q = query.trim().toLowerCase();
      list = list.where((b) {
        return b.nameEn.toLowerCase().contains(q) ||
            b.nameAr.contains(q) ||
            b.categoryEn.toLowerCase().contains(q) ||
            b.categoryAr.contains(q);
      }).toList();
    }

    return list;
  }

  @override
  Future<Business?> getBusinessById(String id) async {
    try {
      return DemoBusinessesFixture.allBusinesses.firstWhere((b) => b.id == id);
    } catch (_) {
      return null;
    }
  }

  @override
  Future<LoyaltyProgram?> getProgramForBusiness(String businessId) async {
    try {
      return DemoBusinessesFixture.allPrograms.firstWhere(
        (p) => p.businessId == businessId,
      );
    } catch (_) {
      return null;
    }
  }
}
