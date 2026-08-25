import {
  Component,
  ViewChild,
  OnInit,
  OnDestroy,
  AfterViewInit,
  ElementRef,
  HostListener,
  AfterViewChecked,
  OnChanges,
  DoCheck,
} from "@angular/core";
import { DomSanitizer } from "@angular/platform-browser";
import { Page } from "../page";
import { PagesService } from "../pages.service";
import { ActivatedRoute, Params, Router } from "@angular/router";
import { SeoService } from "../../common/seo.service";
import { MenuService } from "../../menu/menu.service";
import { Menu } from "../../menu/menu";
import { PackeryComponent } from "../../packery/packery.component";
import { LightBox } from "../../common/lightbox";
import { chunkReducer } from "../../common/helpers";
import { Subscription } from "rxjs";

const MAX_IMAGES_PER_ROW = 4;
const MAX_ROW_HEIGHT = 520;

@Component({
  selector: "app-page-single",
  templateUrl: "./page-single.component.html",
  styleUrls: ["./page-single.component.css"],
})
export class PageSingleComponent
  implements OnInit, OnDestroy, AfterViewInit, AfterViewChecked, DoCheck
{
  @ViewChild(PackeryComponent) packeryComponent: PackeryComponent;
  page: Page;
  menu: Menu = null;
  images: Array<any> = null;
  taggedImages: Array<{ tag_name: string; images: any[] }> = null;
  rowImageGroups = null;
  imageRowStyles = [];
  imageGridHeight = 0;
  maxImageRowHeight = Number.POSITIVE_INFINITY;
  termSlug: string = null;
  fadeInHero = false;
  fadeInPackery = false;
  showBackTopButton = false;
  resizeTimeout;
  contactForm: HTMLFormElement;
  contactFormId: string;
  contactFormErrorMessage: string;
  contactFormData: FormData;
  subscription = new Subscription();
  sanitizedContent = null;

  heroSrc = null;
  altHeroSrc = null;
  public lightbox: LightBox;

  constructor(
    private pagesService: PagesService,
    private route: ActivatedRoute,
    private router: Router,
    private menuService: MenuService,
    private elementRef: ElementRef,
    private sanitizer: DomSanitizer,
    private seoService: SeoService
  ) {}

  /**
   * Alt text for a gallery image.
   *
   * Only image.alt is trusted, because it is the one field a person fills in
   * deliberately. Title, caption and description are not used: across all 934
   * images in the library, alt, caption and description are empty without
   * exception, and every title is a filename in disguise - "DSCF0015-Edit",
   * "21384248434_54b57a0ca1_o", "arca-7". A filename read aloud by a screen
   * reader is worse than a plain description of the page.
   *
   * So the fallback describes the work rather than the file. Adding real alt
   * text in WordPress will override it here with no code change.
   */
  altFor(image): string {
    if (!image) {
      return "";
    }
    const authored = (image.alt || "").toString().replace(/\s+/g, " ").trim();
    if (authored) {
      return authored;
    }
    const pageName = this.page && this.page.title && this.page.title.rendered;
    return pageName
      ? `${pageName} — food photography by Krescent Carasso`
      : "Food photography by Krescent Carasso";
  }

  @HostListener("window:resize", ["$event"]) // for window scroll events
  resize() {
    if (this.resizeTimeout) {
      clearTimeout(this.resizeTimeout);
    }
    this.resizeTimeout = setTimeout(() => {
      if (this.lightbox) {
        this.lightbox.resize();
      }
      if (this.rowImageGroups) {
        this.computeRowImageCount();
      }
    }, 200);
  }

  get showPackery() {
    return (
      !!this.page && !!this.page.acf && this.page.acf.grid_type === "columns"
    );
  }

  get showImageRows() {
    return (
      !!this.page &&
      !!this.rowImageGroups &&
      this.rowImageGroups.length > 0 &&
      !!this.imageRowStyles &&
      this.imageRowStyles.length > 0 &&
      this.page.acf.grid_type === "rows"
    );
  }

  getContactFormId(content: string) {
    const match = content.match(/id="wpcf7-f([^-]+)-\S+"/);
    return match ? match[1] : null;
  }

  computeRowImageCount() {
    this.maxImageRowHeight = Number.POSITIVE_INFINITY;
    let imagesPerRow = 1;
    while (
      !this.showPackery &&
      // maxImageRowHeight is set by positionImageRows()
      this.maxImageRowHeight > MAX_ROW_HEIGHT &&
      imagesPerRow <= MAX_IMAGES_PER_ROW
    ) {
      this.rowImageGroups = this.getRowImageGroups(imagesPerRow++);
      this.positionImageRows();
    }
  }

  onChangeForm() {
    this.sanitizedContent = this.sanitizer.bypassSecurityTrustHtml(
      document.querySelector(".content").innerHTML
    );
  }

  ngDoCheck() {
    const contentNode = document.querySelector(".content");
    if (contentNode && this.sanitizedContent) {
      Array.from(document.querySelectorAll("input"))
        .filter(
          (i: HTMLInputElement) =>
            !!["your-name", "your-email", "your-subject"].find(
              (name) => name === i.getAttribute("name")
            )
        )
        .forEach((element) => {
          element.setAttribute("value", element.value);
        });
      (i: HTMLInputElement) => ({
        value: i.value,
        name: i.getAttribute("name"),
      });
      const textarea = document.querySelector("textarea");
      if (textarea) {
        textarea.innerHTML = textarea.value;
      }
      if (contentNode.innerHTML.trim()) {
        this.sanitizedContent = this.sanitizer.bypassSecurityTrustHtml(
          contentNode.innerHTML
        );
      }
    }
  }

  getPage(parentSlug, termSlug?) {
    this.pagesService.getPage(parentSlug).subscribe(async (res) => {
      if (!res[0]) {
        // No such page: ":parent/:slug" matched a URL that does not exist.
        this.seoService.setNotFound();
        return;
      }
      this.page = res[0] as Page;
      this.seoService.setForPage(this.page, this.router.url);
      this.sanitizedContent = this.sanitizer.bypassSecurityTrustHtml(
        this.page.content.rendered
      );
      this.taggedImages = this.page.acf.tagged_gallery;
      this.images = this.taggedImages
        ? this.taggedImages.reduce((images, taggedGallery) => {
            return images.concat(taggedGallery.images);
          }, [])
        : this.page.acf.gallery;
      if (!!this.taggedImages) {
        // remove tagged images from filler so that they are not duped
        const allSiteImages = await this.pagesService
          .getAllImagesInAllPages()
          .toPromise();
        const fillerImages = allSiteImages
          .filter(
            (fillerImage) =>
              this.images.findIndex(
                (tagged) => fillerImage.id === tagged.id
              ) === -1
          )
          .sort((a, b) => Math.random() * 2 - 1);
        this.images = this.images.concat(fillerImages);
      }
      this.computeRowImageCount();
      this.fadeInHero = false;
      this.fadeInPackery = false;
      this.showBackTopButton = false;
      this.heroSrc = null;
      setTimeout(() => {
        this.contactFormId = this.getContactFormId(this.page.content.rendered);
        this.contactFormErrorMessage = null;
      }, 1000);
      const preload = new Image();
      preload.addEventListener("load", () => {
        this.heroSrc = preload.src;
      });
      preload.src = this.page.acf.hero_image.url;
      this.altHeroSrc =
        this.page.slug === "about"
          ? this.page.acf.grid_image.sizes.medium_large
          : null;
      setTimeout(() => {
        this.fadeInHero = true;
        this.fadeInPackery = true;
        this.showBackTopButton = true;
      }, 2000);
      if (this.taggedImages) {
        this.filterGallery(termSlug);
      }
      this.scrollToTop();
    });
  }

  ngOnInit() {
    this.route.params.forEach((params: Params) => {
      let parent = params["parent"];
      let slug = params["slug"];
      // if the parent is 'explore' then show the explore page...
      if (parent === "explore") {
        if (!this.page || this.page.slug !== "explore") {
          this.page = null;
          this.getPage("explore", slug);
        } else {
          if (slug !== undefined) {
            this.filterGallery(slug);
          }
        }
      } else {
        // otherwise just show the page
        if (!!slug) {
          this.page = null;
          this.getPage(slug);
        } else {
          this.page = null;
          const page =
            this.route.snapshot.url[0] && this.route.snapshot.url[0].path;
          this.getPage(page || "home");
        }
      }
    });
  }

  async createLightbox() {
    if (!this.lightbox) {
      const menu = await this.menuService.getMenuObservable().toPromise();
      const gridSelector =
        menu.slug === "projects"
          ? ".theme-collection__lightbox-area"
          : ".image-grids";
      const gridElement =
        this.elementRef.nativeElement.querySelectorAll(gridSelector);
      this.lightbox = new LightBox(
        gridElement[gridElement.length - 1],
        this.elementRef.nativeElement.querySelector(
          ".theme-image-grid__enlarged-image"
        ),
        this.elementRef.nativeElement.querySelector(
          ".theme-image-grid__enlarged-image img"
        ),
        this.elementRef.nativeElement.querySelector(
          ".theme-image-grid__enlarged-image-backdrop"
        ),
        this.elementRef.nativeElement.querySelector(
          ".theme-image-grid__lightbox-previous"
        ),
        this.elementRef.nativeElement.querySelector(
          ".theme-image-grid__lightbox-next"
        )
      );
    }
    this.subscription.add(
      this.menuService.getMenuObservable().subscribe((menu) => {
        this.subscription.add(
          menu.getActiveParentObservable().subscribe((activeParent) => {
            this.lightbox.setClassName(null);
            const imageSet =
              !!this.images &&
              this.images.map((i) => ({
                src: i.url,
                width: i.width,
                height: i.height,
              }));
            if (imageSet) {
              this.lightbox.setImageSet(imageSet);
            }
          })
        );
      })
    );
  }

  ngAfterViewInit(): void {
    this.createLightbox();
    // Init lightbox
    // if (this.images) {
    //   this.createLightbox();
    // }
  }

  ngOnDestroy() {
    this.fadeInHero = false;
    if (this.lightbox) {
      this.lightbox.destroy();
      this.lightbox = null;
    }
    this.subscription.unsubscribe();
  }

  scrollToTop() {
    document.documentElement.classList.toggle("scrolling", true);
    document.documentElement.scrollTop = 0;
    document.documentElement.classList.toggle("scrolling", false);
  }

  filterGallery(termSlug: string) {
    this.termSlug = termSlug;
    if (this.taggedImages) {
      this.images.forEach((image) => {
        image.hidden = true;
      });
      this.taggedImages.forEach((taggedGallery) => {
        taggedGallery.images.forEach((image: any, i: number) => {
          image.hidden = taggedGallery.tag_name !== this.termSlug;
        });
      });
      if (this.packeryComponent) {
        this.packeryComponent.updateVisibleImages();
      }
    }
  }

  getRowImageGroups(count: number) {
    return this.images ? this.images.reduce(chunkReducer(count), [[]]) : [];
  }

  positionImageRows() {
    this.imageGridHeight = 0;
    const padding = window.innerWidth > 768 ? 6 : 0;
    // uncomment this to prevent really tall rows
    // const minRatioDivisor = 3;
    this.imageRowStyles = [];
    const rowImageCount =
      this.rowImageGroups[0] && this.rowImageGroups[0].length;
    if (!rowImageCount) {
      return;
    }
    this.rowImageGroups.forEach((rowImages: any[]) => {
      let rowWidth = document.querySelector(".image-grids").clientWidth;
      let heights = [];
      let widths = [];
      let styles: any = { images: [], row: {} };
      this.imageRowStyles.push(styles);
      rowImages.forEach((image: any, i) => {
        widths[i] = image.width;
        heights[i] = image.height;
      });
      // to scale all of the images to the same target height
      // we must multiply each image's dimensions
      // by the target height divided by the image height
      //
      // we compute the target height by determining the row's height
      // when all of its images are scaled to fill the row
      //
      let imagesWidth = widths.reduce((sum, w, i) => {
        return sum + w / heights[i];
      }, 0);
      const computedHeight =
        (rowWidth - (rowImages.length - 1) * padding) / imagesWidth;
      let targetImageHeight =
        rowImages.length === rowImageCount
          ? computedHeight
          : Math.min(computedHeight, MAX_ROW_HEIGHT);
      // uncomment this to prevent really tall rows
      // targetImageHeight = Math.min(targetImageHeight, rowWidth / minRatioDivisor);
      rowImages.forEach((image: any, i) => {
        let imageStyles: any = {};
        imageStyles.width = (targetImageHeight * widths[i]) / heights[i] + "px";
        imageStyles.left =
          widths.slice(0, i).reduce(function (sum, w, j) {
            return (
              sum + (padding + (targetImageHeight * widths[j]) / heights[j])
            );
          }, 0) + "px";
        imageStyles.height = targetImageHeight + "px";
        styles.images.push(imageStyles);
      });
      styles.row.height = padding + targetImageHeight + "px";
      styles.row.width =
        widths.reduce(function (sum, w, j) {
          return sum + (padding + (targetImageHeight * widths[j]) / heights[j]);
        }, 0) -
        padding +
        "px";
      // styles.row.margin = "0 auto";
    });
    this.maxImageRowHeight = 0;
    this.imageGridHeight = this.imageRowStyles.reduce((sum, { row }) => {
      const height = parseInt(row.height, 10);
      this.maxImageRowHeight = Math.max(this.maxImageRowHeight, height);
      return sum + height;
    }, 0);
  }

  ngAfterViewChecked() {
    if (this.lightbox && !this.lightbox.initialized) {
      this.lightbox.initialize();
    }
    // make Wordpress links work in angular
    const links = document.querySelectorAll(".theme-body-text .content a");
    Array.prototype.slice.call(links).forEach((link) => {
      const href = link.href;
      if (href.indexOf(window.location.hostname) > -1) {
        link.onclick = (e) => {
          e.preventDefault();
          this.menuService.navigateToRouteInURL(href);
        };
      }
    });
    if (!!this.contactFormId) {
      this.contactForm = this.elementRef.nativeElement.querySelector("form");
      this.contactForm.action = null;
      if (this.contactFormData) {
        for (let i = 0; i < this.contactForm.elements.length; i++) {
          const type = this.contactForm[i].getAttribute("type");
          if (type !== "submit") {
            const fieldValue = this.contactFormData.get(
              this.contactForm[i].name
            );
            this.contactForm[i].value = fieldValue;
          }
        }
      }
      if (!this.contactForm.onsubmit) {
        this.contactForm.onsubmit = (e) => {
          e.preventDefault();
          e.stopImmediatePropagation();
          this.contactFormData = new FormData(this.contactForm);
          this.pagesService
            .submitContactForm(this.contactFormData, this.contactFormId)
            .then((responseBody) => {
              this.scrollToTop();
              if (responseBody.status === "validation_failed") {
                this.contactFormErrorMessage = responseBody.message;
              }
              if (responseBody.status === "mail_sent") {
                this.contactFormId = null;
                this.contactFormErrorMessage =
                  "Your message has been sent. Thank you for getting in touch.";
              }
            });
        };
      }
    }
  }
}
