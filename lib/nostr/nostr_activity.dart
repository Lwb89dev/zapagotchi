class NostrActivity {
  const NostrActivity({
    required this.posts,
    required this.photoPosts,
    required this.videoPosts,
    required this.comments,
    required this.shares,
    required this.zapsSent,
    required this.zapsReceived,
  });

  final int posts;
  final int photoPosts;
  final int videoPosts;
  final int comments;
  final int shares;
  final int zapsSent;
  final int zapsReceived;

  static const empty = NostrActivity(
    posts: 0,
    photoPosts: 0,
    videoPosts: 0,
    comments: 0,
    shares: 0,
    zapsSent: 0,
    zapsReceived: 0,
  );

  int get experience =>
      posts * 3 +
      photoPosts * 5 +
      videoPosts * 6 +
      comments * 2 +
      shares +
      zapsSent * 10 +
      zapsReceived * 8;

  bool get hasActivity => experience > 0;
}
