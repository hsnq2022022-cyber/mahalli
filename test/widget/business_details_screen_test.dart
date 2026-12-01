import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mahalli/core/constants/app_constants.dart';
import 'package:mahalli/features/customer/business_details/screens/business_details_screen.dart';
import 'test_helper.dart';

void main() {
  group('BusinessDetailsScreen Widget Tests', () {
    testWidgets('Renders Milano Coffee details, program, branches, and membership status', (tester) async {
      await tester.pumpWidget(
        createTestableWidget(
          child: const BusinessDetailsScreen(
            businessId: AppConstants.milanoBusinessId,
          ),
        ),
      );

      await tester.pumpAndSettle();

      // Verify business title
      expect(find.text('Milano Coffee'), findsWidgets);

      // Verify about section
      expect(find.text('About This Place'), findsOneWidget);

      // Verify program title
      expect(find.text('Loyalty Program'), findsOneWidget);
      expect(find.text('1 Stamp per Qualifying Visit'), findsOneWidget);

      // Verify branches
      expect(find.text('Branches & Locations'), findsOneWidget);
      expect(find.text('Al-Mansour Main Branch'), findsOneWidget);
      expect(find.text('Karrada Branch'), findsOneWidget);

      // Verify membership button status (already member)
      expect(find.textContaining('You Are a Member'), findsOneWidget);
    });
  });
}
