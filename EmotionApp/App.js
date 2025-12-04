import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  Dimensions,
  StyleSheet,
  Button
} from 'react-native';
import { Asset } from 'expo-asset';
import { Audio } from 'expo-av';

const { width } = Dimensions.get('window');

const audioFiles = [
  require('./assets/audio/audio1.wav'),
  require('./assets/audio/audio2.wav'),
  require('./assets/audio/audio3.wav'),
  require('./assets/audio/audio4.wav'),
  require('./assets/audio/audio5.wav'),
];

const emotionColors = {
  happy: '#FFD93D',
  sad: '#6BC5D2',
  angry: '#FF6B6B',
  neutral: '#A8A8A8',
  fear: '#9D50BB',
  surprise: '#FF9A3D',
  disgust: '#8BC34A',
  default: '#667eea'
};

const emotionIcons = {
  happy: '😊',
  sad: '😢',
  angry: '😠',
  neutral: '😐',
  fear: '😨',
  surprise: '😲',
  disgust: '🤢',
  error: '❌'
};

export default function App() {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedAudio, setSelectedAudio] = useState(null);
  const [recording, setRecording] = useState(null);
  const [animation] = useState(new Animated.Value(0));
  const [confidenceAnim] = useState(new Animated.Value(0));

  useEffect(() => {
    Audio.requestPermissionsAsync();
  }, []);

  const startAnimation = () => {
    Animated.sequence([
      Animated.timing(animation, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
      Animated.timing(confidenceAnim, {
        toValue: 1,
        duration: 1000,
        useNativeDriver: false,
      }),
    ]).start();
  };

  const resetAnimation = () => {
    animation.setValue(0);
    confidenceAnim.setValue(0);
  };

  const startRecording = async () => {
    try {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });

      const { recording } = await Audio.Recording.createAsync(
        Audio.RECORDING_OPTIONS_PRESET_HIGH_QUALITY
      );

      setRecording(recording);
    } catch (err) {
      console.error('Помилка при старті запису:', err);
    }
  };

  const stopRecording = async () => {
    if (!recording) return;

    setLoading(true);
    setResult(null);

    try {
      await recording.stopAndUnloadAsync();
      const uri = recording.getURI();

      sendRecordedAudio(uri);
    } catch (err) {
      console.error('Помилка при зупинці запису:', err);
      setLoading(false);
    }
  };

  const sendRecordedAudio = async (uri) => {
    resetAnimation();
    setSelectedAudio(null);

    try {
      const formData = new FormData();
      formData.append('file', {
        uri,
        name: 'recording.wav',
        type: 'audio/wav',
      });

      const response = await fetch('http://192.168.1.105:8000/predict/', {
        method: 'POST',
        body: formData,
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const data = await response.json();

      setResult({
        emotion: data.emotion,
        confidence: data.confidence,
        probabilities: data.probabilities,
        inferenceTime: data.inferenceTime || data.processing_time?.inference,
      });

      startAnimation();
    } catch (error) {
      console.error('Помилка:', error);
      setResult({ emotion: 'Помилка', confidence: 0 });
      startAnimation();
    }

    setLoading(false);
    setRecording(null);
  };

  const sendAudioFile = async (audioFile, index) => {
    resetAnimation();
    setLoading(true);
    setResult(null);
    setSelectedAudio(index);

    try {
      const asset = Asset.fromModule(audioFile);
      await asset.downloadAsync();

      const formData = new FormData();
      formData.append('file', {
        uri: asset.localUri || asset.uri,
        name: 'audio.wav',
        type: 'audio/wav',
      });

      const response = await fetch('http://192.168.1.105:8000/predict/', {
        method: 'POST',
        body: formData,
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const data = await response.json();

      setResult({
        emotion: data.emotion,
        confidence: data.confidence,
        probabilities: data.probabilities,
        inferenceTime: data.inferenceTime || data.processing_time?.inference,
      });

      startAnimation();
    } catch (error) {
      console.error('Помилка:', error);
      setResult({ emotion: 'Помилка', confidence: 0 });
      startAnimation();
    }

    setLoading(false);
  };

  const getEmotionColor = (emotion) => emotionColors[emotion?.toLowerCase()] || emotionColors.default;
  const getEmotionIcon = (emotion) => emotionIcons[emotion?.toLowerCase()] || '❓';

  const ConfidenceBar = ({ emotion, probability, color }) => {
    const barWidth = confidenceAnim.interpolate({
      inputRange: [0, 1],
      outputRange: ['0%', `${probability * 100}%`],
    });

    return (
      <View style={styles.confidenceItem}>
        <View style={styles.confidenceHeader}>
          <View style={styles.emotionRow}>
            <Text style={styles.emotionIcon}>{getEmotionIcon(emotion)}</Text>
            <Text style={styles.emotionLabel}>{emotion}</Text>
          </View>
          <Text style={styles.percentage}>{(probability * 100).toFixed(1)}%</Text>
        </View>
        <View style={styles.barContainer}>
          <Animated.View style={[styles.bar, { width: barWidth, backgroundColor: color }]} />
        </View>
      </View>
    );
  };

  const slideIn = { transform: [{ translateY: animation.interpolate({ inputRange: [0, 1], outputRange: [50, 0] }) }], opacity: animation };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContainer}>
        <View style={styles.header}>
          <Text style={styles.headerIcon}>🎤</Text>
          <Text style={styles.title}>Аналізатор Емоцій</Text>
          <Text style={styles.subtitle}>Виберіть аудіо або запишіть свій голос</Text>
        </View>

        <View style={styles.audioGrid}>
          {audioFiles.map((file, index) => (
            <TouchableOpacity
              key={index}
              style={[styles.audioButton, selectedAudio === index && styles.audioButtonSelected]}
              onPress={() => sendAudioFile(file, index)}
              disabled={loading}
            >
              <Text style={styles.audioButtonText}>Аудіо {index + 1}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={{ marginBottom: 20 }}>
          <Button title={recording ? 'Зупинити запис' : 'Записати аудіо'} onPress={recording ? stopRecording : startRecording} />
        </View>

        {loading && <ActivityIndicator size="large" color="#fff" style={{ marginTop: 20 }} />}

        {result && !loading && (
          <Animated.View style={[styles.resultContainer, slideIn]}>
            <View style={[styles.resultHeader, { backgroundColor: getEmotionColor(result.emotion) }]}>
              <Text style={styles.resultIcon}>{getEmotionIcon(result.emotion)}</Text>
              <Text style={styles.resultTitle}>{`Емоція: ${result.emotion}`}</Text>
              <Text style={styles.confidenceMain}>{`Впевненість: ${(result.confidence*100).toFixed(1)}%`}</Text>
              {result.inferenceTime && (
                <View style={styles.inferenceContainer}>
                  <Text style={styles.inferenceLabel}>⏱ Час інференсу на бекенді:</Text>
                  <Text style={styles.inferenceValue}>{result.inferenceTime.toFixed(2)} ms</Text>
                </View>
              )}
            </View>

            <View style={styles.detailsContainer}>
              {result.probabilities && Object.entries(result.probabilities).map(([emotion, prob]) => (
                <ConfidenceBar key={emotion} emotion={emotion} probability={prob} color={getEmotionColor(emotion)} />
              ))}
            </View>
          </Animated.View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#667eea' },
  scrollContainer: { flexGrow: 1, padding: 20, paddingTop: 60 },
  header: { alignItems: 'center', marginBottom: 40 },
  headerIcon: { fontSize: 48, marginBottom: 16 },
  title: { fontSize: 32, fontWeight: 'bold', color: 'white', marginBottom: 8, textAlign: 'center' },
  subtitle: { fontSize: 16, color: 'rgba(255,255,255,0.9)', textAlign: 'center', lineHeight: 20 },
  audioGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 20 },
  audioButton: { width: (width-60)/2, height: 60, marginBottom: 15, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.2)', justifyContent: 'center', alignItems: 'center' },
  audioButtonSelected: { backgroundColor: '#FFD93D' },
  audioButtonText: { color: 'white', fontWeight: '600' },
  resultContainer: { backgroundColor: 'white', borderRadius: 20, marginVertical: 20, paddingBottom: 20, overflow: 'hidden' },
  resultHeader: { padding: 20, alignItems: 'center', borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  resultIcon: { fontSize: 32, marginBottom: 8 },
  resultTitle: { color: 'white', fontSize: 24, fontWeight: 'bold', marginBottom: 4 },
  confidenceMain: { color: 'white', fontSize: 18, fontWeight: '600' },
  inferenceContainer: { marginTop: 10, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6, alignItems: 'center' },
  inferenceLabel: { color: 'white', fontSize: 14, fontWeight: '500' },
  inferenceValue: { color: 'white', fontSize: 16, fontWeight: '700', marginTop: 2 },
  detailsContainer: { padding: 20 },
  confidenceItem: { marginBottom: 10 },
  confidenceHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  emotionRow: { flexDirection: 'row', alignItems: 'center' },
  emotionIcon: { fontSize: 16, marginRight: 8 },
  emotionLabel: { fontSize: 14, fontWeight: '600', color: '#333', textTransform: 'capitalize' },
  percentage: { fontSize: 14, fontWeight: '600', color: '#666' },
  barContainer: { height: 8, backgroundColor: '#f0f0f0', borderRadius: 4 },
  bar: { height: '100%', borderRadius: 4 },
});
