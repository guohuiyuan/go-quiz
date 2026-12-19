#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>
#import "quiz.h"

@interface Quiz : UIResponder <UIApplicationDelegate, WKNavigationDelegate>
@property(strong,nonatomic) UIWindow *window;
@property(copy,nonatomic) NSString *origin;
@end

@implementation Quiz
- (BOOL)application:(UIApplication *)app didFinishLaunchingWithOptions:(NSDictionary *)options {
    self.window = [[UIWindow alloc] initWithFrame:UIScreen.mainScreen.bounds];
    UIViewController *controller = [UIViewController new];
    self.window.rootViewController = controller;
    UILabel *label = [[UILabel alloc] initWithFrame:self.window.bounds];
    label.backgroundColor = UIColor.systemBackgroundColor;
    label.textAlignment = NSTextAlignmentCenter;
    label.text = @"知晴 · 正在打开题库…";
    controller.view = label;
    [self.window makeKeyAndVisible];
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
        NSString *dir = NSSearchPathForDirectoriesInDomains(NSDocumentDirectory, NSUserDomainMask, YES).firstObject;
        char *url = QuizStart((char *)dir.fileSystemRepresentation);
        NSString *base = [NSString stringWithUTF8String:url];
        free(url);
        dispatch_async(dispatch_get_main_queue(), ^{
            if (!base.length) { label.text = @"无法打开题库，请检查存储空间"; return; }
            self.origin = base;
            WKWebView *web = [[WKWebView alloc] initWithFrame:self.window.bounds];
            web.navigationDelegate = self;
            controller.view = web;
            [web loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:base]]];
        });
    });
    return YES;
}
- (void)webView:(WKWebView *)web decidePolicyForNavigationAction:(WKNavigationAction *)action decisionHandler:(void (^)(WKNavigationActionPolicy))handler {
    handler([action.request.URL.absoluteString hasPrefix:self.origin] ? WKNavigationActionPolicyAllow : WKNavigationActionPolicyCancel);
}
@end
int main(int argc, char **argv) {
    @autoreleasepool { return UIApplicationMain(argc, argv, nil, NSStringFromClass(Quiz.class)); }
}
