plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "com.rapsstar.voicechat"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.rapsstar.voicechat"
        minSdk = 24
        targetSdk = 35
        versionCode = (System.currentTimeMillis() / 60000L).toInt()
        versionName = (System.getenv("VOICE_VERSI") ?: "1.0.0")
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            // Ditandatangani kunci debug supaya bisa dipasang langsung tanpa
            // menyiapkan kunci rilis terpisah.
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures { compose = true }
}

dependencies {
    // Firebase proyek raps-star: login, daftar room, kursi, dan pensinyalan suara.
    implementation(platform("com.google.firebase:firebase-bom:33.5.1"))
    implementation("com.google.firebase:firebase-auth")
    implementation("com.google.firebase:firebase-database")
    implementation("com.google.firebase:firebase-firestore")
    // Suara room real time antar HP (WebRTC), tanpa server.
    implementation("io.github.webrtc-sdk:android:125.6422.07")
    val composeBom = platform("androidx.compose:compose-bom:2024.10.01")
    implementation(composeBom)
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.core:core-ktx:1.15.0")
    debugImplementation("androidx.compose.ui:ui-tooling")
}
