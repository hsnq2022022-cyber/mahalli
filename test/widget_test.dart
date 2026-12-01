// Minimal widget test for Mahalli application.
// Verifies that the app builds without crashing.

import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/material.dart';
import 'package:mahalli/main.dart';

void main() {
  testWidgets('Mahalli app builds', (WidgetTester tester) async {
    // Build the Mahalli app.
    await tester.pumpWidget(const MahalliApp());
    // Allow any pending animations to settle.
    await tester.pumpAndSettle();
    // Verify that a MaterialApp and at least one Scaffold are present.
    expect(find.byType(MaterialApp), findsOneWidget);
    expect(find.byType(Scaffold), findsWidgets);
  });
}
