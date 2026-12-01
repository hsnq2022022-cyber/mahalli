import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mahalli/features/customer/discover/screens/discover_screen.dart';
import 'test_helper.dart';

void main() {
  group('DiscoverScreen Widget Tests', () {
    testWidgets('Renders search field, filter chips, and business cards', (tester) async {
      await tester.pumpWidget(
        createTestableWidget(
          child: const DiscoverScreen(),
        ),
      );

      await tester.pumpAndSettle();

      // Check search hint
      expect(find.text('Search coffees, restaurants...'), findsOneWidget);

      // Check chips scoped to ChoiceChip
      expect(
        find.descendant(
          of: find.byType(ChoiceChip),
          matching: find.text('All'),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: find.byType(ChoiceChip),
          matching: find.text('Cafes & Coffee'),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: find.byType(ChoiceChip),
          matching: find.text('Restaurants'),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: find.byType(ChoiceChip),
          matching: find.text('Bakeries & Desserts'),
        ),
        findsOneWidget,
      );

      // Check business listings
      expect(find.text('Milano Coffee'), findsOneWidget);
      expect(find.text('Damascus Sweet Bakery'), findsOneWidget);
      expect(find.text('Cedar Roastery & Grill'), findsOneWidget);
    });

    testWidgets('Filter by category chip updates displayed businesses', (tester) async {
      await tester.pumpWidget(
        createTestableWidget(
          child: const DiscoverScreen(),
        ),
      );

      await tester.pumpAndSettle();

      // Tap 'Bakeries & Desserts' chip
      await tester.tap(
        find.descendant(
          of: find.byType(ChoiceChip),
          matching: find.text('Bakeries & Desserts'),
        ),
      );
      await tester.pumpAndSettle();

      // Bakery should be present
      expect(find.text('Damascus Sweet Bakery'), findsOneWidget);
      // Others should not be present
      expect(find.text('Milano Coffee'), findsNothing);
      expect(find.text('Cedar Roastery & Grill'), findsNothing);
    });
  });
}
