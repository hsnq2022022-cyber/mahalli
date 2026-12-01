import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mahalli/features/customer/home/screens/home_screen.dart';
import 'test_helper.dart';

void main() {
  group('HomeScreen Widget Tests', () {
    testWidgets('Renders HomeScreen with greeting, stats, active cards, and featured spots', (tester) async {
      await tester.pumpWidget(
        createTestableWidget(
          child: const Scaffold(
            body: HomeScreen(),
          ),
        ),
      );

      // Settle async futures from repositories
      await tester.pumpAndSettle();

      // Check greeting & user name
      expect(find.text('Welcome back,'), findsOneWidget);
      expect(find.text('Sami Al-Mansoor'), findsOneWidget);

      // Check quick stats
      expect(find.text('Active Cards'), findsWidgets);
      expect(find.text('Stamps Earned'), findsWidgets);

      // Check Active Cards section & Milano hero card
      expect(find.text('Active Stamp Cards'), findsOneWidget);
      expect(find.text('Milano Coffee'), findsWidgets);

      // Check Featured Places section
      expect(find.text('Featured Local Spots'), findsOneWidget);

      // Check Recent Activity section
      expect(find.text('Recent Activity'), findsOneWidget);
    });
  });
}
