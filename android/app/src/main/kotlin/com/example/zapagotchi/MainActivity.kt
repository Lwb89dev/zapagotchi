package com.example.zapagotchi

import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        flutterEngine.platformViewsController.registry.registerViewFactory(
            "zapagotchi/habitat",
            HabitatViewFactory(flutterEngine.dartExecutor.binaryMessenger),
        )
    }
}
