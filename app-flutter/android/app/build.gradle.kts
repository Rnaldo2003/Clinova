import java.util.Properties

plugins {
    id("com.android.application")
    id("kotlin-android")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

// Clave propia para firmar la version final (opcional, ver README). android/key.properties no se sube a git.
val archivoClave = rootProject.file("key.properties")
val datosClave = Properties()
if (archivoClave.exists()) {
    archivoClave.inputStream().use { datosClave.load(it) }
}

android {
    namespace = "hn.clinnova.clinnova_movil"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }

    kotlinOptions {
        jvmTarget = JavaVersion.VERSION_11.toString()
    }

    defaultConfig {
        // TODO: Specify your own unique Application ID (https://developer.android.com/studio/build/application-id.html).
        applicationId = "hn.clinnova.clinnova_movil"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    signingConfigs {
        if (archivoClave.exists()) {
            create("release") {
                storeFile = rootProject.file(datosClave.getProperty("storeFile"))
                storePassword = datosClave.getProperty("storePassword")
                keyAlias = datosClave.getProperty("keyAlias")
                keyPassword = datosClave.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            // Sin clave propia se firma con la de depuracion: sirve para pruebas, no para Google Play
            signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
        }
    }
}

flutter {
    source = "../.."
}

gradle.taskGraph.whenReady {
    if (!archivoClave.exists() && allTasks.any { it.path == ":app:assembleRelease" || it.path == ":app:bundleRelease" }) {
        logger.warn("AVISO: version firmada con la clave de depuracion. Antes de repartirla, ver 'Firmar la app' en el README.")
    }
}
