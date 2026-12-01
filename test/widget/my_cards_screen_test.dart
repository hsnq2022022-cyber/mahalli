import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mahalli/features/customer/loyalty/screens/my_cards_screen.dart';
import 'package:mahalli/features/customer/loyalty/widgets/interactive_stamp_card.dart';
import 'test_helper.dart';

void main() {
  group('MyCardsScreen Widget Tests', () {
    testWidgets('Renders list of customer loyalty cards', (tester) async {
      await tester.pumpWidget(
        createTestableWidget(child: const MyCardsScreen()),
      );

      await tester.pumpAndSettle();

      // Demo fixture provides exactly one loyalty card.
      expect(find.byType(InteractiveStampCard), findsOneWidget);
    });
  });
}
