import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mahalli/features/customer/loyalty/widgets/interactive_stamp_card.dart';
import 'package:mahalli/features/customer/loyalty/widgets/stamp_slot_widget.dart';
import 'package:mahalli/repositories/fixtures/demo_loyalty_data.dart';
import 'test_helper.dart';

void main() {
  group('Milano Coffee 6/8 Interactive Stamp Card Widget Tests', () {
    testWidgets('Renders Milano Coffee card with exactly 6 filled and 2 empty slots', (tester) async {
      final card = DemoLoyaltyDataFixture.milanoCard;

      await tester.pumpWidget(
        createTestableWidget(
          child: Scaffold(
            body: SingleChildScrollView(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: InteractiveStampCard(card: card),
              ),
            ),
          ),
        ),
      );

      await tester.pumpAndSettle();

      // Verify business name
      expect(find.text('Milano Coffee'), findsOneWidget);

      // Verify progress string "6 of 8 stamps"
      expect(find.text('6 of 8 stamps'), findsOneWidget);

      // Verify 8 StampSlotWidgets exist in total
      final slotFinder = find.byType(StampSlotWidget);
      expect(slotFinder, findsNWidgets(8));

      // Verify filled vs empty count
      int filledCount = 0;
      int emptyCount = 0;

      for (int i = 0; i < 8; i++) {
        final slotWidget = tester.widget<StampSlotWidget>(slotFinder.at(i));
        if (slotWidget.isEarned) {
          filledCount++;
        } else {
          emptyCount++;
        }
      }

      expect(filledCount, equals(6));
      expect(emptyCount, equals(2));

      // Verify percentage: 75%
      expect(find.text('75%'), findsOneWidget);
    });

    testWidgets('Slot tap opens slot details dialog and QR button toggles card side', (tester) async {
      final card = DemoLoyaltyDataFixture.milanoCard;

      await tester.pumpWidget(
        createTestableWidget(
          child: Scaffold(
            body: SingleChildScrollView(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: InteractiveStampCard(card: card),
              ),
            ),
          ),
        ),
      );

      await tester.pumpAndSettle();

      // Tap slot 6 (filled)
      final slot6 = find.widgetWithText(StampSlotWidget, '6');
      expect(slot6, findsOneWidget);
      await tester.tap(slot6);
      await tester.pumpAndSettle();

      // Verify dialog appears
      expect(find.text('Stamps Earned #6'), findsOneWidget);

      // Close dialog
      await tester.tap(find.text('Close'));
      await tester.pumpAndSettle();

      // Tap QR button to toggle back side
      final qrButton = find.text('QR');
      expect(qrButton, findsOneWidget);
      await tester.tap(qrButton);
      await tester.pumpAndSettle();

      // Verify QR side is displayed
      expect(find.text('Demo Stamp QR'), findsOneWidget);
      expect(find.text('Card ID: #MLN-8842-DEMO'), findsOneWidget);
    });

    testWidgets('Renders properly in Arabic locale (ميلانو كوفي)', (tester) async {
      final card = DemoLoyaltyDataFixture.milanoCard;

      await tester.pumpWidget(
        createTestableWidget(
          locale: const Locale('ar'),
          child: Scaffold(
            body: SingleChildScrollView(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: InteractiveStampCard(card: card),
              ),
            ),
          ),
        ),
      );

      await tester.pumpAndSettle();

      expect(find.text('ميلانو كوفي'), findsOneWidget);
      expect(find.text('ختم لكل زيارة مؤهلة'), findsOneWidget);
      expect(find.text('6 من 8 أختام'), findsOneWidget);
    });
  });
}
